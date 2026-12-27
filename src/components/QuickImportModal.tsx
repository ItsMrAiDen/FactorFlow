import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Pill,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  DEPARTMENTS,
  DIRECTION_OPTION_LABELS,
  type AiFactorExtraction,
  type Company,
  type DepartmentId,
  type FactorDirection,
  type QuickImportDraft,
  type QuickImportMode,
  type QuickImportResult,
  type ReceiptImage,
} from '../types';
import {
  formatBytes,
  formatDateJalali,
  formatDateShort,
  formatMoney,
  formatNumber,
  formatRial,
  normalizeDigits,
  todayISO,
} from '../lib/format';
import { cleanCompanyName, findMatchingCompany, localExtractFactorText } from '../lib/aiImport';
import {
  compressForScan,
  compressForStorage,
  describeGeminiError,
  extractFactorFromTextWithGemini,
  extractFactorWithGemini,
  getSavedGeminiKey,
  saveGeminiKey,
  type CompressedImage,
} from '../lib/scanner';

interface QuickImportModalProps {
  open: boolean;
  initialMode: QuickImportMode;
  initialDepartment: DepartmentId;
  companies: Company[];
  nextSerialNumber: number;
  onClose: () => void;
  onImport: (draft: QuickImportDraft, receipt: ReceiptImage | null) => Promise<QuickImportResult>;
  onViewCompany: (department: DepartmentId, companyId: string) => void;
}

type Stage = 'input' | 'review' | 'done';

interface DraftForm {
  department: DepartmentId;
  companyName: string;
  factorNumber: string;
  date: string;
  totalAmount: string;
  items: string;
  notes: string;
  direction: FactorDirection;
}

function parseAmountInput(value: string): number {
  return Number(normalizeDigits(value).replace(/[,\s،٬]/g, ''));
}

export function QuickImportModal({
  open,
  initialMode,
  initialDepartment,
  companies,
  nextSerialNumber,
  onClose,
  onImport,
  onViewCompany,
}: QuickImportModalProps) {
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [mode, setMode] = useState<QuickImportMode>(initialMode);
  const [stage, setStage] = useState<Stage>('input');
  const [apiKey, setApiKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [keyMsg, setKeyMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<CompressedImage | null>(null);
  const [attachPhoto, setAttachPhoto] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [usedAi, setUsedAi] = useState(false);
  const [draft, setDraft] = useState<DraftForm | null>(null);
  const [result, setResult] = useState<QuickImportResult | null>(null);

  // Reset everything whenever the dialog is opened.
  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setStage('input');
    setApiKey(getSavedGeminiKey());
    setKeyInput('');
    setKeyMsg(null);
    setText('');
    setPhoto(null);
    setAttachPhoto(true);
    setAnalyzing(false);
    setSaving(false);
    setError('');
    setNotice('');
    setUsedAi(false);
    setDraft(null);
    setResult(null);
    if (uploadRef.current) uploadRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
    if (initialMode === 'text') {
      const t = window.setTimeout(() => textareaRef.current?.focus(), 120);
      return () => window.clearTimeout(t);
    }
  }, [open, initialMode, initialDepartment]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !analyzing && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, analyzing, saving, onClose]);

  const trimmedCompany = draft?.companyName.trim() ?? '';
  const matchedCompany = useMemo(
    () =>
      trimmedCompany.length >= 2
        ? findMatchingCompany(companies, trimmedCompany, draft?.department)
        : null,
    [companies, trimmedCompany, draft?.department]
  );
  const effectiveDepartment: DepartmentId = matchedCompany
    ? matchedCompany.department
    : draft?.department ?? initialDepartment;
  const effectiveIsMed = effectiveDepartment === 'medicine';
  const accentButton = effectiveIsMed
    ? 'bg-teal-700 hover:bg-teal-800'
    : 'bg-rose-600 hover:bg-rose-700';
  const accentSoft = effectiveIsMed
    ? 'border-teal-200 bg-teal-50/70'
    : 'border-rose-200 bg-rose-50/70';

  if (!open) return null;

  const updateDraft = (patch: Partial<DraftForm>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setError('');
  };

  const resetToInput = (clearSource: boolean) => {
    setStage('input');
    setError('');
    setNotice('');
    setUsedAi(false);
    setKeyMsg(null);
    if (clearSource) {
      setText('');
      setPhoto(null);
      setAttachPhoto(true);
      setDraft(null);
      setResult(null);
    }
    if (mode === 'text') {
      window.setTimeout(() => textareaRef.current?.focus(), 80);
    }
  };

  const handleSaveInlineKey = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setKeyMsg({ kind: 'err', text: 'کلید Gemini را وارد کنید.' });
      return;
    }
    saveGeminiKey(trimmed);
    setApiKey(trimmed);
    setKeyInput('');
    setKeyMsg({ kind: 'ok', text: 'کلید Gemini ذخیره شد؛ حالا تحلیل با هوش مصنوعی فعال است.' });
  };

  const applyExtraction = (ext: AiFactorExtraction, aiUsed: boolean, info: string) => {
    setDraft({
      department: ext.department,
      companyName: cleanCompanyName(ext.companyName),
      factorNumber: ext.factorNumber,
      date: ext.date || todayISO(),
      totalAmount: ext.totalAmount !== null ? String(Math.round(ext.totalAmount)) : '',
      items: ext.items,
      notes: ext.notes,
      direction: ext.direction,
    });
    setUsedAi(aiUsed);
    setNotice(info);
    setError('');
    setStage('review');
  };

  const handleAnalyzeText = async () => {
    const source = text.trim();
    if (!source || analyzing) return;
    setAnalyzing(true);
    setError('');
    const key = getSavedGeminiKey();
    try {
      if (key) {
        try {
          const ext = await extractFactorFromTextWithGemini(source, initialDepartment, key);
          applyExtraction(
            ext,
            true,
            'هوش مصنوعی متن را تحلیل کرد و فقط اطلاعات لازم فاکتور را استخراج کرد؛ متن‌های اضافه و نامربوط نادیده گرفته شدند. لطفاً مقادیر را بررسی کنید.'
          );
          return;
        } catch (err) {
          const local = localExtractFactorText(source, initialDepartment, companies);
          if (local) {
            applyExtraction(
              local,
              false,
              `تحلیل هوش مصنوعی ناموفق بود: ${describeGeminiError(err)} به‌جای آن تحلیل ساده روی متن انجام شد؛ لطفاً مقادیر را با دقت بررسی و در صورت نیاز ویرایش کنید.`
            );
            return;
          }
          setError(`تحلیل هوش مصنوعی ناموفق بود: ${describeGeminiError(err)}`);
          return;
        }
      }

      const local = localExtractFactorText(source, initialDepartment, companies);
      if (!local) {
        setError(
          'هیچ اطلاعات مفیدی از این متن پیدا نشد. مطمئن شوید متن فاکتور (نام فروشنده، تاریخ، مبلغ یا اقلام) را چسبانده‌اید یا بخش‌های لازم را دستی وارد کنید.'
        );
        return;
      }
      applyExtraction(
        local,
        false,
        'کلید Gemini تنظیم نشده است؛ متن با تحلیل ساده بررسی شد. برای تحلیل دقیق متن‌های شلوغ با هوش مصنوعی، کلید Gemini را در کادر بالا وارد کنید.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const runPhotoAnalysis = async (forScan: CompressedImage, key: string) => {
    const ext = await extractFactorWithGemini(forScan, initialDepartment, key);
    const extracted: AiFactorExtraction = {
      department: ext.department ?? initialDepartment,
      companyName: ext.companyName,
      factorNumber: ext.factorNumber,
      date: ext.date,
      totalAmount: ext.totalAmount,
      items: ext.itemSummary,
      notes: ext.notes,
      direction: ext.direction ?? 'we_owe',
    };
    const hasSomething = Boolean(
      cleanCompanyName(extracted.companyName) ||
        extracted.factorNumber ||
        extracted.totalAmount !== null ||
        extracted.items
    );
    if (!hasSomething) {
      setError(
        'هوش مصنوعی نتوانست اطلاعات مفیدی از این عکس استخراج کند. عکس واضح‌تری امتحان کنید یا از بخش «متن فاکتور» استفاده کنید.'
      );
      return;
    }
    applyExtraction(
      extracted,
      true,
      'هوش مصنوعی عکس فاکتور را خواند و اطلاعات مهم را استخراج کرد. لطفاً مقادیر را بررسی کنید.'
    );
  };

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || analyzing) return;
    const key = getSavedGeminiKey();
    if (!key) {
      setError('برای خواندن عکس فاکتور با هوش مصنوعی، ابتدا کلید Gemini را در کادر بالا وارد کنید.');
      return;
    }
    setAnalyzing(true);
    setError('');
    setNotice('');
    try {
      const [forScan, forStore] = await Promise.all([
        compressForScan(file),
        compressForStorage(file, 120 * 1024),
      ]);
      setPhoto(forStore);
      setAttachPhoto(true);
      await runPhotoAnalysis(forScan, key);
    } catch (err) {
      setError(describeGeminiError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReanalyzePhoto = async () => {
    if (!photo || analyzing) return;
    const key = getSavedGeminiKey();
    if (!key) {
      setError('برای خواندن عکس فاکتور با هوش مصنوعی، ابتدا کلید Gemini را در کادر بالا وارد کنید.');
      return;
    }
    setAnalyzing(true);
    setError('');
    try {
      await runPhotoAnalysis(photo, key);
    } catch (err) {
      setError(describeGeminiError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSwitchMode = (next: QuickImportMode) => {
    if (analyzing || saving || next === mode) return;
    setMode(next);
    setError('');
    if (next === 'text') {
      window.setTimeout(() => textareaRef.current?.focus(), 80);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || saving) return;
    const companyName = cleanCompanyName(draft.companyName);
    if (companyName.length < 2) {
      setError('نام شرکت یا شخص (فروشنده) را وارد کنید.');
      return;
    }
    const amount = parseAmountInput(draft.totalAmount);
    if (draft.totalAmount.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      setError('مبلغ کل فاکتور را به تومان وارد کنید.');
      return;
    }
    if (!draft.date) {
      setError('تاریخ فاکتور را انتخاب کنید.');
      return;
    }
    if (!draft.factorNumber.trim() && !draft.items.trim()) {
      setError('شماره فاکتور یا خلاصه اقلام خریداری‌شده را وارد کنید.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const receipt: ReceiptImage | null =
        photo && attachPhoto
          ? {
              id: '',
              department: effectiveDepartment,
              dataUrl: photo.dataUrl,
              sizeBytes: photo.sizeBytes,
              width: photo.width,
              height: photo.height,
              updatedAt: new Date().toISOString(),
            }
          : null;
      const res = await onImport(
        {
          department: effectiveDepartment,
          companyName,
          factorNumber: draft.factorNumber.trim(),
          date: draft.date,
          totalAmount: Math.round(amount),
          items: draft.items.trim(),
          notes: draft.notes.trim(),
          direction: draft.direction,
        },
        receipt
      );
      setResult(res);
      setStage('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت فاکتور ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  const keySetupBox = !apiKey ? (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900">
      <div className="flex items-start gap-2">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <div className="font-bold">کلید Gemini تنظیم نشده است</div>
          <p className="mt-0.5">
            برای تحلیل هوشمند عکس و متن‌های شلوغ، کلید رایگان Gemini را از Google AI Studio بگیرید و
            همین‌جا بچسبانید. کلید فقط در همین مرورگر ذخیره می‌شود و تحلیل به اینترنت نیاز دارد.{' '}
            {mode === 'text'
              ? 'تا وقتی کلید وارد نشده، متن با تحلیل ساده بررسی می‌شود.'
              : 'تا وقتی کلید وارد نشده، عکس خوانده نمی‌شود.'}
          </p>
        </div>
      </div>
      <form onSubmit={handleSaveInlineKey} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          value={keyInput}
          onChange={(e) => {
            setKeyInput(e.target.value);
            setKeyMsg(null);
          }}
          placeholder="کلید API جمنای (AIza...)"
          autoComplete="off"
          aria-label="کلید API جمنای"
          className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-slate-900 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!keyInput.trim()}
          className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          ذخیره کلید
        </button>
      </form>
      {keyMsg && (
        <p
          className={`mt-1.5 font-medium ${
            keyMsg.kind === 'ok' ? 'text-emerald-700' : 'text-red-700'
          }`}
        >
          {keyMsg.text}
        </p>
      )}
    </div>
  ) : null;

  const parsedAmount = draft ? parseAmountInput(draft.totalAmount) : NaN;
  const hasParsedAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !analyzing && !saving) onClose();
      }}
    >
      <div className="my-4 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${
                effectiveIsMed ? 'bg-teal-700' : 'bg-rose-600'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 id="quick-import-title" className="text-base font-bold text-slate-900">
                ثبت سریع فاکتور با هوش مصنوعی
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">
                عکس یا متن فاکتور را بدهید؛ بخش، شرکت/شخص، تاریخ، مبلغ و اقلام خریداری‌شده تشخیص داده
                می‌شود و فاکتور در جای درست ثبت می‌شود.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={analyzing || saving}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* INPUT STAGE */}
        {stage === 'input' && (
          <div className="space-y-4 p-5">
            {/* Mode tabs */}
            <div
              role="tablist"
              aria-label="روش ورود فاکتور"
              className="flex rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              {(
                [
                  { id: 'photo', label: 'عکس فاکتور', icon: Camera },
                  { id: 'text', label: 'متن فاکتور', icon: FileText },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSwitchMode(tab.id)}
                    disabled={analyzing || saving}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60 ${
                      active
                        ? `bg-white shadow-xs ${effectiveIsMed ? 'text-teal-800' : 'text-rose-700'}`
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {keySetupBox}

            {mode === 'text' ? (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="quick-text-input"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    متن فاکتور (از پیامک، واتساپ، اسکنر یا هر جای دیگر)
                  </label>
                  <textarea
                    id="quick-text-input"
                    ref={textareaRef}
                    rows={7}
                    dir="auto"
                    value={text}
                    disabled={analyzing}
                    onChange={(e) => {
                      setText(e.target.value);
                      setError('');
                    }}
                    placeholder={
                      'متن کامل و شلوغ فاکتور را اینجا بچسبانید؛ مثلاً:\nسلام، فاکتور خرید امروز:\nفروشنده: پخش داروی آپکس\nتاریخ: ۱۴۰۵/۱۰/۰۶\n۳۰ بسته ایبوپروفن ۴۰۰ + ۲۰ بسته سرم نمکی\nجمع کل: ۲٬۵۰۰٬۰۰۰ تومان\nلطفاً زودتر واریز کنید. با تشکر'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                  />
                  <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                    نگران شلوغی متن نباشید؛ هوش مصنوعی فقط اطلاعات لازم فاکتور (بخش، شرکت/شخص، تاریخ،
                    مبلغ و محصولات خریداری‌شده) را برمی‌دارد و بقیه متن را نادیده می‌گیرد.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="quick-analyze-btn"
                    onClick={() => void handleAnalyzeText()}
                    disabled={analyzing || !text.trim()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                      effectiveIsMed
                        ? 'bg-teal-700 hover:bg-teal-800'
                        : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {analyzing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4" />
                    )}
                    <span>
                      {analyzing
                        ? 'در حال تحلیل متن...'
                        : apiKey
                          ? 'تحلیل متن با هوش مصنوعی'
                          : 'تحلیل متن (حالت ساده)'}
                    </span>
                  </button>
                  {text && (
                    <button
                      type="button"
                      onClick={() => {
                        setText('');
                        setError('');
                      }}
                      disabled={analyzing}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      پاک کردن متن
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={uploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelected(e)}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelected(e)}
                />

                {photo ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row">
                    <img
                      src={photo.dataUrl}
                      alt="پیش‌نمایش عکس فاکتور"
                      className="h-28 w-28 rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="flex-1 text-center sm:text-start">
                      <p className="text-xs leading-5 text-slate-600">
                        عکس انتخاب شد ({formatBytes(photo.sizeBytes)}). اگر تحلیل قبلی کامل نبود،
                        می‌توانید دوباره تحلیل کنید یا عکس دیگری انتخاب کنید.
                      </p>
                      <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => void handleReanalyzePhoto()}
                          disabled={analyzing || saving || !apiKey}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>تحلیل دوباره عکس</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => uploadRef.current?.click()}
                          disabled={analyzing || saving}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>انتخاب عکس دیگر</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
                    <ImageIcon className="h-8 w-8 text-slate-300" />
                    <p className="text-xs leading-5 text-slate-600">
                      از فاکتور عکس بگیرید یا عکس آن را از گوشی/لپ‌تاپ انتخاب کنید؛ هوش مصنوعی آن را
                      می‌خواند و اطلاعات مهم را استخراج می‌کند.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        id="quick-photo-capture"
                        onClick={() => cameraRef.current?.click()}
                        disabled={analyzing || saving || !apiKey}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Camera className="h-4 w-4" />
                        <span>گرفتن عکس</span>
                      </button>
                      <button
                        type="button"
                        id="quick-photo-upload"
                        onClick={() => uploadRef.current?.click()}
                        disabled={analyzing || saving || !apiKey}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Upload className="h-4 w-4" />
                        <span>بارگذاری تصویر</span>
                      </button>
                    </div>
                  </div>
                )}

                {analyzing && (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                    <span>در حال خواندن عکس فاکتور با هوش مصنوعی...</span>
                  </div>
                )}
              </div>
            )}

            {mode === 'text' && analyzing && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                <span>در حال تحلیل متن با هوش مصنوعی؛ متن‌های اضافه نادیده گرفته می‌شوند...</span>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span>شماره ترتیبی فاکتور بعدی: {formatNumber(nextSerialNumber)}</span>
              <span>پس از تحلیل، قبل از ثبت نهایی می‌توانید مقادیر را بررسی و ویرایش کنید.</span>
            </div>
          </div>
        )}

        {/* REVIEW STAGE */}
        {stage === 'review' && draft && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5 ${
                usedAi
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {usedAi ? (
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              )}
              <span>{notice || 'مقادیر استخراج‌شده را بررسی کنید.'}</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Department */}
              <div>
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  بخش (محل ثبت فاکتور)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['medicine', 'cosmetics'] as const).map((dept) => {
                    const active = effectiveDepartment === dept;
                    const Icon = dept === 'medicine' ? Pill : Sparkles;
                    const palette =
                      dept === 'medicine'
                        ? 'border-teal-500 bg-teal-50 text-teal-900'
                        : 'border-rose-500 bg-rose-50 text-rose-900';
                    return (
                      <button
                        key={dept}
                        type="button"
                        id={`qi-dept-${dept}`}
                        disabled={Boolean(matchedCompany)}
                        onClick={() => updateDraft({ department: dept })}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold disabled:cursor-not-allowed ${
                          active ? palette : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        } ${matchedCompany && !active ? 'opacity-50' : ''}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>
                          {dept === 'medicine' ? 'دارو و محصولات دارویی' : 'آرایشی و بهداشتی'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  {matchedCompany
                    ? `این شرکت/شخص از قبل در بخش «${DEPARTMENTS[matchedCompany.department].name}» ثبت شده است؛ فاکتور در همان بخش ثبت می‌شود.`
                    : `شرکت/شخص جدید در بخش «${DEPARTMENTS[effectiveDepartment].name}» ساخته می‌شود.`}
                </p>
              </div>

              {/* Company / person */}
              <div>
                <label
                  htmlFor="qi-company"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  نام شرکت / شخص (فروشنده) <span className="text-red-500">*</span>
                </label>
                <input
                  id="qi-company"
                  type="text"
                  list="qi-company-list"
                  value={draft.companyName}
                  onChange={(e) => updateDraft({ companyName: e.target.value })}
                  placeholder="مثلاً: پخش داروی آپکس"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                />
                <datalist id="qi-company-list">
                  {companies.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
                {matchedCompany ? (
                  <p className="mt-1 text-[11px] leading-5 font-medium text-emerald-700">
                    شرکت/شخص موجود پیدا شد: «{matchedCompany.name}» — فاکتور به همین شرکت اضافه
                    می‌شود.
                  </p>
                ) : trimmedCompany.length >= 2 ? (
                  <p className="mt-1 text-[11px] leading-5 font-medium text-sky-700">
                    شرکت/شخص جدید ساخته می‌شود و فاکتور به آن اضافه می‌شود.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">
                    نام فروشنده را وارد کنید؛ اگر در سایت نباشد، خودکار ساخته می‌شود.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="qi-date" className="mb-1 block text-xs font-semibold text-slate-700">
                  تاریخ فاکتور <span className="text-red-500">*</span>
                </label>
                <input
                  id="qi-date"
                  type="date"
                  required
                  value={draft.date}
                  onChange={(e) => updateDraft({ date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                />
                {draft.date && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    شمسی: {formatDateJalali(draft.date)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="qi-factor-number"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  شماره فاکتور (چاپی روی برگه)
                </label>
                <input
                  id="qi-factor-number"
                  type="text"
                  value={draft.factorNumber}
                  onChange={(e) => updateDraft({ factorNumber: e.target.value })}
                  placeholder="مثلاً: INV-2041"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qi-amount"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  مبلغ کل (تومان) <span className="text-red-500">*</span>
                </label>
                <input
                  id="qi-amount"
                  type="text"
                  inputMode="decimal"
                  value={draft.totalAmount}
                  onChange={(e) => updateDraft({ totalAmount: e.target.value })}
                  placeholder="مثلاً: 1250000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
                {hasParsedAmount && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    معادل ریالی: {formatRial(Math.round(parsedAmount))}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="qi-direction"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  جهت فاکتور
                </label>
                <select
                  id="qi-direction"
                  value={draft.direction}
                  onChange={(e) => updateDraft({ direction: e.target.value as FactorDirection })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="we_owe">{DIRECTION_OPTION_LABELS.we_owe}</option>
                  <option value="they_owe">{DIRECTION_OPTION_LABELS.they_owe}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="qi-items" className="mb-1 block text-xs font-semibold text-slate-700">
                محصولات خریداری‌شده
              </label>
              <textarea
                id="qi-items"
                rows={3}
                value={draft.items}
                onChange={(e) => updateDraft({ items: e.target.value })}
                placeholder="مثلاً: آموکسی‌سیلین ۵۰۰ میلی‌گرم (۴۰ جعبه)، ایبوپروفن ۴۰۰ میلی‌گرم (۳۰ بسته)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="qi-notes" className="mb-1 block text-xs font-semibold text-slate-700">
                یادداشت (اختیاری)
              </label>
              <input
                id="qi-notes"
                type="text"
                value={draft.notes}
                onChange={(e) => updateDraft({ notes: e.target.value })}
                placeholder="تخفیف، مالیات، سررسید چک..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {photo && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <img
                  src={photo.dataUrl}
                  alt="پیش‌نمایش عکس فاکتور"
                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                />
                <label className="flex flex-1 cursor-pointer items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachPhoto}
                    onChange={(e) => setAttachPhoto(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    ذخیره عکس فاکتور همراه فاکتور ({formatBytes(photo.sizeBytes)})
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      عکس به‌عنوان رسید فاکتور نگهداری می‌شود.
                    </span>
                  </span>
                </label>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
                {error}
              </p>
            )}

            <div className={`rounded-xl border px-3 py-2 text-xs leading-5 text-slate-700 ${accentSoft}`}>
              خلاصه ثبت: بخش{' '}
              <strong className="text-slate-900">{DEPARTMENTS[effectiveDepartment].name}</strong> ·
              شرکت/شخص{' '}
              <strong className="text-slate-900">{trimmedCompany || '—'}</strong>{' '}
              {matchedCompany ? '(موجود)' : '(جدید)'} · شماره ترتیبی بعدی:{' '}
              <strong className="text-slate-900">{formatNumber(nextSerialNumber)}</strong>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => resetToInput(false)}
                disabled={saving}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                بازگشت و ویرایش متن / عکس
              </button>
              <button
                type="submit"
                id="qi-submit-btn"
                disabled={saving}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${accentButton}`}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  {saving
                    ? 'در حال ثبت...'
                    : matchedCompany
                      ? 'ثبت فاکتور برای همین شرکت'
                      : 'ساخت شرکت جدید و ثبت فاکتور'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* DONE STAGE */}
        {stage === 'done' && result && (
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h3 className="mt-2 text-base font-bold text-emerald-900">
                فاکتور با موفقیت ثبت شد
              </h3>
              <p className="mt-1 text-sm text-emerald-800">
                شماره ترتیبی فاکتور:{' '}
                <strong className="tabular-nums">{formatNumber(result.serialNumber)}</strong>
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-slate-500">بخش</span>
                <span className="font-semibold text-slate-900">
                  {DEPARTMENTS[result.department].name}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-slate-500">شرکت / شخص</span>
                <span className="text-end font-semibold text-slate-900">
                  {result.companyName}
                  <span
                    className={`ms-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      result.createdCompany
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {result.createdCompany ? 'شرکت جدید ساخته شد' : 'شرکت موجود'}
                  </span>
                </span>
              </div>
              {draft && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-slate-500">تاریخ</span>
                    <span className="text-end text-slate-800">{formatDateShort(draft.date)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-slate-500">مبلغ کل</span>
                    <span className="text-end font-semibold text-slate-900 tabular-nums">
                      {formatMoney(parseAmountInput(draft.totalAmount) || 0)}
                    </span>
                  </div>
                  {draft.items && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="shrink-0 text-xs text-slate-500">اقلام</span>
                      <span className="text-end text-xs leading-5 text-slate-700">
                        {draft.items}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => resetToInput(true)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                ثبت فاکتور بعدی
              </button>
              <button
                type="button"
                id="qi-view-company-btn"
                onClick={() => {
                  onViewCompany(result.department, result.companyId);
                  onClose();
                }}
                className={`rounded-lg px-5 py-2 text-sm font-semibold text-white ${accentButton}`}
              >
                مشاهده فاکتورهای این شرکت
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
