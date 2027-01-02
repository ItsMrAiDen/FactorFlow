import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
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
  type AiFactorExtraction,
  type Company,
  type DepartmentId,
  type FactorComputed,
  type FactorDirection,
  type QuickImportDraft,
  type QuickImportMode,
  type QuickImportResult,
  type ReceiptImage,
} from '../types';
import { useCurrency } from '../lib/currency';
import { findSimilarFactors } from '../lib/duplicates';
import {
  formatBytes,
  formatDateJalali,
  formatDateShort,
  formatMoney,
  formatNumber,
  normalizeDigits,
  todayISO,
} from '../lib/format';
import { handleRapidFormKeyDown } from '../lib/keyboardNav';
import { AmountInput } from './AmountInput';
import { JalaliDateInput } from './JalaliDateInput';
import { cleanCompanyName, findMatchingCompany, localExtractFactorText } from '../lib/aiImport';
import {
  getAiConfig,
  getProviderMeta,
  isAiProviderConfigured,
  saveProviderQuickKey,
} from '../lib/aiConfig';
import {
  compressForScan,
  compressForStorage,
  describeAiError,
  extractFactorFromTextWithAi,
  extractFactorWithAi,
  type CompressedImage,
} from '../lib/scanner';
import { getDepartmentMeta, getDirectionOptionLabel, useLang } from '../lib/i18n';

interface QuickImportModalProps {
  open: boolean;
  initialMode: QuickImportMode;
  initialDepartment: DepartmentId;
  companies: Company[];
  allFactors?: FactorComputed[];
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
  allFactors = [],
  nextSerialNumber,
  onClose,
  onImport,
  onViewCompany,
}: QuickImportModalProps) {
  const { lang, tr } = useLang();
  const { formatPrimary } = useCurrency();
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

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setStage('input');
    setApiKey(isAiProviderConfigured(getAiConfig()) ? 'ready' : '');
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
    ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
    : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500';
  const accentSoft = effectiveIsMed
    ? 'border-teal-200 bg-teal-50/70 dark:border-teal-900/70 dark:bg-teal-950/35'
    : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/70 dark:bg-rose-950/35';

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
    const cfg = getAiConfig();
    const meta = getProviderMeta(cfg.provider);
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setKeyMsg({
        kind: 'err',
        text: tr(`کلید ${meta.shortName} را وارد کنید.`, `Enter an API key for ${meta.shortName}.`),
      });
      return;
    }
    saveProviderQuickKey(trimmed, cfg.provider);
    setApiKey('ready');
    setKeyInput('');
    setKeyMsg({
      kind: 'ok',
      text: tr(
        `کلید ${meta.shortName} ذخیره شد؛ حالا تحلیل با هوش مصنوعی فعال است.`,
        `${meta.shortName} key saved — AI extraction is now active.`
      ),
    });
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
    const cfg = getAiConfig();
    const configured = isAiProviderConfigured(cfg);
    try {
      if (configured) {
        try {
          const ext = await extractFactorFromTextWithAi(source, initialDepartment, cfg);
          applyExtraction(
            ext,
            true,
            tr(
              'هوش مصنوعی متن را تحلیل کرد و فقط اطلاعات لازم فاکتور را استخراج کرد؛ متن‌های اضافه و نامربوط نادیده گرفته شدند. لطفاً مقادیر را بررسی کنید.',
              'AI parsed the text and extracted only invoice details while ignoring clutter. Please review before saving.'
            )
          );
          return;
        } catch (err) {
          const local = localExtractFactorText(source, initialDepartment, companies);
          if (local) {
            applyExtraction(
              local,
              false,
              tr(
                `تحلیل هوش مصنوعی ناموفق بود: ${describeAiError(err)} به‌جای آن تحلیل ساده روی متن انجام شد؛ لطفاً مقادیر را با دقت بررسی و در صورت نیاز ویرایش کنید.`,
                `AI analysis failed: ${describeAiError(err)} Basic local parsing was used instead; please carefully review all fields.`
              )
            );
            return;
          }
          setError(
            tr(
              `تحلیل هوش مصنوعی ناموفق بود: ${describeAiError(err)}`,
              `AI analysis failed: ${describeAiError(err)}`
            )
          );
          return;
        }
      }

      const local = localExtractFactorText(source, initialDepartment, companies);
      if (!local) {
        setError(
          tr(
            'هیچ اطلاعات مفیدی از این متن پیدا نشد. مطمئن شوید متن فاکتور (نام فروشنده، تاریخ، مبلغ یا اقلام) را چسبانده‌اید یا کلید هوش مصنوعی را در بالا وارد کنید.',
            'No invoice fields could be detected from this text. Ensure it contains supplier, date, amount, or items, or add an AI key above.'
          )
        );
        return;
      }
      applyExtraction(
        local,
        false,
        tr(
          'کلید هوش مصنوعی تنظیم نشده است؛ متن با تحلیل ساده بررسی شد. برای تحلیل دقیق متن‌های شلوغ با هوش مصنوعی، کلید سرویس خود را در کادر بالا وارد کنید.',
          'No AI key configured — parsed locally. Enter your API key above (or choose a provider in Settings) for smarter extraction on messy text.'
        )
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const runPhotoAnalysis = async (forScan: CompressedImage) => {
    const ext = await extractFactorWithAi(forScan, initialDepartment, getAiConfig());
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
        tr(
          'هوش مصنوعی نتوانست اطلاعات مفیدی از این عکس استخراج کند. عکس واضح‌تری امتحان کنید یا از بخش «متن فاکتور» استفاده کنید.',
          'AI could not extract clear details from this photo. Try a sharper image or paste invoice text instead.'
        )
      );
      return;
    }
    applyExtraction(
      extracted,
      true,
      tr(
        'هوش مصنوعی عکس فاکتور را خواند و اطلاعات مهم را استخراج کرد. لطفاً مقادیر را بررسی کنید.',
        'AI scanned the invoice photo and extracted key fields. Please review below before saving.'
      )
    );
  };

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || analyzing) return;
    const cfg = getAiConfig();
    if (!isAiProviderConfigured(cfg)) {
      const meta = getProviderMeta(cfg.provider);
      setError(
        tr(
          `برای خواندن عکس فاکتور با هوش مصنوعی، ابتدا کلید ${meta.shortName} را در کادر بالا وارد کنید (یا از تب متن استفاده کنید).`,
          `Enter your ${meta.shortName} API key above first to scan photos (or switch to Paste Text).`
        )
      );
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
      await runPhotoAnalysis(forScan);
    } catch (err) {
      setError(describeAiError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReanalyzePhoto = async () => {
    if (!photo || analyzing) return;
    const cfg = getAiConfig();
    if (!isAiProviderConfigured(cfg)) {
      const meta = getProviderMeta(cfg.provider);
      setError(
        tr(
          `برای خواندن عکس فاکتور با هوش مصنوعی، ابتدا کلید ${meta.shortName} را در کادر بالا وارد کنید.`,
          `Enter your ${meta.shortName} API key above first to scan photos with AI.`
        )
      );
      return;
    }
    setAnalyzing(true);
    setError('');
    try {
      await runPhotoAnalysis(photo);
    } catch (err) {
      setError(describeAiError(err));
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
      setError(tr('نام شرکت یا شخص (فروشنده) را وارد کنید.', 'Enter the supplier or company name.'));
      return;
    }
    const amount = parseAmountInput(draft.totalAmount);
    if (draft.totalAmount.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      setError(tr('مبلغ کل فاکتور را به تومان وارد کنید.', 'Enter a valid total amount in Toman.'));
      return;
    }
    if (!draft.date) {
      setError(tr('تاریخ فاکتور را انتخاب کنید.', 'Select an invoice date.'));
      return;
    }
    if (!draft.factorNumber.trim() && !draft.items.trim()) {
      setError(
        tr(
          'شماره فاکتور یا خلاصه اقلام خریداری‌شده را وارد کنید.',
          'Enter a factor number or summary of purchased items.'
        )
      );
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
      setError(err instanceof Error ? err.message : tr('ثبت فاکتور ناموفق بود.', 'Failed to import factor.'));
    } finally {
      setSaving(false);
    }
  };

  const activeAiMeta = getProviderMeta(getAiConfig().provider);
  const keySetupBox = !apiKey ? (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/45 dark:text-amber-200">
      <div className="flex items-start gap-2">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div>
          <div className="font-bold">
            {tr(
              `کلید ${activeAiMeta.shortName} تنظیم نشده است`,
              `${activeAiMeta.shortName} API Key Not Set`
            )}
          </div>
          <p className="mt-0.5">
            {tr(
              `برای تحلیل هوشمند، کلید رایگان ${activeAiMeta.shortName} را از `,
              `For smart AI extraction, grab a free ${activeAiMeta.shortName} key from `
            )}
            <a
              href={activeAiMeta.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline"
            >
              {activeAiMeta.docsLabel}
            </a>
            {tr(
              ' بگیرید و بچسبانید (یا از تنظیمات → هوش مصنوعی سرویس‌های دیگر مثل OpenRouter، Groq، Mistral، Hugging Face، Gemini یا Ollama را انتخاب کنید). ',
              ' and paste it below (or open Settings → AI to switch between OpenRouter, Groq, Mistral, Hugging Face, Gemini, or local Ollama). '
            )}
            {mode === 'text'
              ? tr(
                  'تا وقتی کلید وارد نشده، متن با تحلیل ساده بررسی می‌شود.',
                  'Without a key, text will be parsed with basic local rules.'
                )
              : tr(
                  'برای اسکن عکس کلید نیاز است.',
                  'An API key is required to scan photos automatically.'
                )}
          </p>
        </div>
      </div>
      <form onSubmit={handleSaveInlineKey} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          dir="ltr"
          value={keyInput}
          onChange={(e) => {
            setKeyInput(e.target.value);
            setKeyMsg(null);
          }}
          placeholder={`${activeAiMeta.shortName} API Key (${activeAiMeta.keyPlaceholder})`}
          autoComplete="off"
          aria-label={tr(`کلید API ${activeAiMeta.shortName}`, `${activeAiMeta.shortName} API Key`)}
          className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-slate-900 focus:border-amber-500 focus:outline-none dark:border-amber-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={!keyInput.trim()}
          className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-50 dark:bg-amber-600 dark:hover:bg-amber-500"
        >
          {tr('ذخیره کلید', 'Save Key')}
        </button>
      </form>
      {keyMsg && (
        <p
          className={`mt-1.5 font-medium ${
            keyMsg.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
          }`}
        >
          {keyMsg.text}
        </p>
      )}
    </div>
  ) : null;

  const parsedAmount = draft ? parseAmountInput(draft.totalAmount) : NaN;
  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of companies) map.set(c.id, c.name);
    return map;
  }, [companies]);
  const similarMatches = useMemo(
    () =>
      draft
        ? findSimilarFactors(
            {
              factorNumber: draft.factorNumber,
              date: draft.date,
              totalAmount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
              companyId: matchedCompany?.id,
            },
            allFactors
          )
        : [],
    [draft, parsedAmount, matchedCompany, allFactors]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 dark:bg-slate-950/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !analyzing && !saving) onClose();
      }}
    >
      <div className="my-4 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${
                effectiveIsMed ? 'bg-teal-700 dark:bg-teal-600' : 'bg-rose-600 dark:bg-rose-600'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 id="quick-import-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                {tr('ثبت سریع فاکتور با هوش مصنوعی', 'Quick AI Factor Entry')}
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                {tr(
                  'عکس یا متن فاکتور را بدهید؛ بخش، شرکت/شخص، تاریخ، مبلغ و اقلام خریداری‌شده تشخیص داده می‌شود و فاکتور در جای درست ثبت می‌شود.',
                  'Provide an invoice photo or text; FactorFlow extracts department, supplier, date, amount, and items for one-click review.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={analyzing || saving}
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label={tr('بستن', 'Close')}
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
              aria-label={tr('روش ورود فاکتور', 'Import method')}
              className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
            >
              {(
                [
                  { id: 'photo', label: tr('عکس فاکتور', 'Factor Photo'), icon: Camera },
                  { id: 'text', label: tr('متن فاکتور', 'Factor Text'), icon: FileText },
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
                        ? `bg-white shadow-xs dark:bg-slate-800 ${effectiveIsMed ? 'text-teal-800 dark:text-teal-300' : 'text-rose-700 dark:text-rose-300'}`
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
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
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {tr(
                      'متن فاکتور (از پیامک، واتساپ، اسکنر یا هر جای دیگر)',
                      'Invoice text (from SMS, WhatsApp, OCR, or delivery note)'
                    )}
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
                    placeholder={tr(
                      'متن کامل و شلوغ فاکتور را اینجا بچسبانید؛ مثلاً:\nسلام، فاکتور خرید امروز:\nفروشنده: پخش داروی آپکس\nتاریخ: ۱۴۰۵/۱۰/۰۶\n۳۰ بسته ایبوپروفن ۴۰۰ + ۲۰ بسته سرم نمکی\nجمع کل: ۲٬۵۰۰٬۰۰۰ تومان\nلطفاً زودتر واریز کنید. با تشکر',
                      'Paste raw invoice text here; e.g.\nHello, today purchase invoice:\nSupplier: Apex Pharma Distribution\nDate: 2026-12-27\n30 packs Ibuprofen 400mg + 20 bags Saline 500ml\nGrand Total: 2,500,000 Toman'
                    )}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:disabled:bg-slate-900"
                  />
                  <p className="mt-1.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                    {tr(
                      'نگران شلوغی متن نباشید؛ هوش مصنوعی فقط اطلاعات لازم فاکتور (بخش، شرکت/شخص، تاریخ، مبلغ و محصولات خریداری‌شده) را برمی‌دارد و بقیه متن را نادیده می‌گیرد.',
                      'No need to clean up the text first — AI picks out department, supplier, date, total amount, and products while ignoring chatter.'
                    )}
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
                        ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                        : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                    }`}
                  >
                    {analyzing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="h-4 w-4" />
                    )}
                    <span>
                      {analyzing
                        ? tr('در حال تحلیل متن...', 'Analyzing text...')
                        : apiKey
                          ? tr('تحلیل متن با هوش مصنوعی', 'Extract with AI')
                          : tr('تحلیل متن (حالت ساده)', 'Parse Text (Basic)')}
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
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {tr('پاک کردن متن', 'Clear Text')}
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
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row">
                    <img
                      src={photo.dataUrl}
                      alt={tr('پیش‌نمایش عکس فاکتور', 'Factor photo preview')}
                      className="h-28 w-28 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <div className="flex-1 text-center sm:text-start">
                      <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                        {tr(
                          `عکس انتخاب شد (${formatBytes(photo.sizeBytes)}). اگر تحلیل قبلی کامل نبود، می‌توانید دوباره تحلیل کنید یا عکس دیگری انتخاب کنید.`,
                          `Photo ready (${formatBytes(photo.sizeBytes)}). You can re-run AI extraction or choose another image.`
                        )}
                      </p>
                      <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => void handleReanalyzePhoto()}
                          disabled={analyzing || saving || !apiKey}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>{tr('تحلیل دوباره عکس', 'Re-analyze Photo')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => uploadRef.current?.click()}
                          disabled={analyzing || saving}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{tr('انتخاب عکس دیگر', 'Choose Another Image')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
                    <ImageIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                      {tr(
                        'از فاکتور عکس بگیرید یا عکس آن را از گوشی/لپ‌تاپ انتخاب کنید؛ هوش مصنوعی آن را می‌خواند و اطلاعات مهم را استخراج می‌کند.',
                        'Take a photo or upload an invoice image; AI will detect supplier, department, date, items, and amount.'
                      )}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        id="quick-photo-capture"
                        onClick={() => cameraRef.current?.click()}
                        disabled={analyzing || saving || !apiKey}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{tr('گرفتن عکس', 'Take Photo')}</span>
                      </button>
                      <button
                        type="button"
                        id="quick-photo-upload"
                        onClick={() => uploadRef.current?.click()}
                        disabled={analyzing || saving || !apiKey}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Upload className="h-4 w-4" />
                        <span>{tr('بارگذاری تصویر', 'Upload Image')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {analyzing && (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-700 dark:text-teal-400" />
                    <span>
                      {tr(
                        `در حال خواندن عکس فاکتور با ${activeAiMeta.shortName}...`,
                        `Reading invoice photo with ${activeAiMeta.shortName}...`
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'text' && analyzing && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700 dark:text-teal-400" />
                <span>
                  {tr(
                    'در حال تحلیل متن با هوش مصنوعی؛ متن‌های اضافه نادیده گرفته می‌شوند...',
                    'Analyzing text with AI and filtering irrelevant details...'
                  )}
                </span>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                {tr('شماره ترتیبی فاکتور بعدی:', 'Next serial #:')} {formatNumber(nextSerialNumber)}
              </span>
              <span>
                {tr(
                  'پس از تحلیل، قبل از ثبت نهایی می‌توانید مقادیر را بررسی و ویرایش کنید.',
                  'You can review and edit all extracted values before saving.'
                )}
              </span>
            </div>
          </div>
        )}

        {/* REVIEW STAGE */}
        {stage === 'review' && draft && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            onKeyDown={handleRapidFormKeyDown}
            className="space-y-4 p-5"
          >
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5 ${
                usedAi
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
              }`}
            >
              {usedAi ? (
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              )}
              <span>
                {notice || tr('مقادیر استخراج‌شده را بررسی کنید.', 'Review the extracted values.')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Department */}
              <div>
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('بخش (محل ثبت فاکتور)', 'Department')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['medicine', 'cosmetics'] as const).map((dept) => {
                    const active = effectiveDepartment === dept;
                    const Icon = dept === 'medicine' ? Pill : Sparkles;
                    const palette =
                      dept === 'medicine'
                        ? 'border-teal-500 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-200';
                    return (
                      <button
                        key={dept}
                        type="button"
                        id={`qi-dept-${dept}`}
                        disabled={Boolean(matchedCompany)}
                        onClick={() => updateDraft({ department: dept })}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold disabled:cursor-not-allowed ${
                          active ? palette : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        } ${matchedCompany && !active ? 'opacity-50' : ''}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{getDepartmentMeta(dept, lang).shortName}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  {matchedCompany
                    ? tr(
                        `این شرکت/شخص از قبل در بخش «${getDepartmentMeta(matchedCompany.department, lang).name}» ثبت شده است؛ فاکتور در همان بخش ثبت می‌شود.`,
                        `Matched existing company under "${getDepartmentMeta(matchedCompany.department, lang).name}".`
                      )
                    : tr(
                        `شرکت/شخص جدید در بخش «${getDepartmentMeta(effectiveDepartment, lang).name}» ساخته می‌شود.`,
                        `A new company will be created under "${getDepartmentMeta(effectiveDepartment, lang).name}".`
                      )}
                </p>
              </div>

              {/* Company / person */}
              <div>
                <label
                  htmlFor="qi-company"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {tr('نام شرکت / شخص (فروشنده)', 'Supplier / Company Name')}{' '}
                  <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  id="qi-company"
                  type="text"
                  list="qi-company-list"
                  value={draft.companyName}
                  onChange={(e) => updateDraft({ companyName: e.target.value })}
                  placeholder={tr('مثلاً: پخش داروی آپکس', 'e.g. Apex Pharma Distribution')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                />
                <datalist id="qi-company-list">
                  {companies.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
                {matchedCompany ? (
                  <p className="mt-1 text-[11px] leading-5 font-medium text-emerald-700 dark:text-emerald-400">
                    {tr(
                      `شرکت/شخص موجود پیدا شد: «${matchedCompany.name}» — فاکتور به همین شرکت اضافه می‌شود.`,
                      `Existing supplier matched: "${matchedCompany.name}" — factor will be added there.`
                    )}
                  </p>
                ) : trimmedCompany.length >= 2 ? (
                  <p className="mt-1 text-[11px] leading-5 font-medium text-sky-700 dark:text-sky-400">
                    {tr(
                      'شرکت/شخص جدید ساخته می‌شود و فاکتور به آن اضافه می‌شود.',
                      'A new supplier profile will be created for this factor.'
                    )}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                    {tr(
                      'نام فروشنده را وارد کنید؛ اگر در سایت نباشد، خودکار ساخته می‌شود.',
                      'Enter supplier name — if new, it will be created automatically.'
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="qi-date" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('تاریخ فاکتور (شمسی)', 'Factor Date (Jalali)')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <JalaliDateInput
                  id="qi-date"
                  required
                  value={draft.date}
                  onChange={(iso) => updateDraft({ date: iso })}
                />
              </div>

              <div>
                <label
                  htmlFor="qi-factor-number"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {tr('شماره فاکتور (چاپی روی برگه)', 'Printed Invoice #')}
                </label>
                <input
                  id="qi-factor-number"
                  type="text"
                  dir="ltr"
                  value={draft.factorNumber}
                  onChange={(e) => updateDraft({ factorNumber: e.target.value })}
                  placeholder={tr('مثلاً: 80710', 'e.g. 80710')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-start text-sm font-bold text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qi-amount"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {tr('مبلغ کل فاکتور', 'Total Amount')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <AmountInput
                  id="qi-amount"
                  required
                  value={draft.totalAmount}
                  onChange={(val) => updateDraft({ totalAmount: val })}
                />
              </div>

              <div>
                <label
                  htmlFor="qi-direction"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {tr('جهت فاکتور', 'Direction')}
                </label>
                <select
                  id="qi-direction"
                  value={draft.direction}
                  onChange={(e) => updateDraft({ direction: e.target.value as FactorDirection })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                >
                  <option value="we_owe">{getDirectionOptionLabel('we_owe', lang)}</option>
                  <option value="they_owe">{getDirectionOptionLabel('they_owe', lang)}</option>
                </select>
              </div>
            </div>

            {similarMatches.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold">
                      {tr(
                        `هشدار فاکتور مشابه / تکراری (${formatNumber(similarMatches.length)} مورد)`,
                        `Similar / Duplicate Factor Warning (${similarMatches.length})`
                      )}
                    </p>
                    <ul className="space-y-0.5 text-[11px] leading-5">
                      {similarMatches.slice(0, 3).map((m) => (
                        <li key={m.factor.id} className="truncate">
                          <strong className="tabular-nums">
                            {m.factor.factorNumber || `#${formatNumber(m.factor.serialNumber)}`}
                          </strong>
                          {companyNameById.get(m.factor.companyId)
                            ? ` · ${companyNameById.get(m.factor.companyId)}`
                            : ''}
                          {` · ${formatDateJalali(m.factor.date)} · ${formatPrimary(m.factor.totalAmount)}`}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="qi-items" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('محصولات خریداری‌شده', 'Purchased Products')}
              </label>
              <textarea
                id="qi-items"
                rows={3}
                value={draft.items}
                onChange={(e) => updateDraft({ items: e.target.value })}
                placeholder={tr(
                  'مثلاً: آموکسی‌سیلین ۵۰۰ میلی‌گرم (۴۰ جعبه)، ایبوپروفن ۴۰۰ میلی‌گرم (۳۰ بسته)',
                  'e.g. Amoxicillin 500mg (40 boxes), Ibuprofen 400mg (30 packs)'
                )}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
              />
            </div>

            <div>
              <label htmlFor="qi-notes" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('یادداشت (اختیاری)', 'Notes (optional)')}
              </label>
              <input
                id="qi-notes"
                type="text"
                value={draft.notes}
                onChange={(e) => updateDraft({ notes: e.target.value })}
                placeholder={tr('تخفیف، مالیات، سررسید چک...', 'Discount, tax, check due date...')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
              />
            </div>

            {photo && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <img
                  src={photo.dataUrl}
                  alt={tr('پیش‌نمایش عکس فاکتور', 'Factor photo preview')}
                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                />
                <label className="flex flex-1 cursor-pointer items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={attachPhoto}
                    onChange={(e) => setAttachPhoto(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    {tr(
                      `ذخیره عکس فاکتور همراه فاکتور (${formatBytes(photo.sizeBytes)})`,
                      `Save receipt image with this factor (${formatBytes(photo.sizeBytes)})`
                    )}
                    <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(
                        'عکس به‌عنوان رسید فاکتور نگهداری می‌شود.',
                        'Stored as the invoice receipt attachment.'
                      )}
                    </span>
                  </span>
                </label>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300">
                {error}
              </p>
            )}

            <div className={`rounded-xl border px-3 py-2 text-xs leading-5 text-slate-700 dark:text-slate-200 ${accentSoft}`}>
              {tr('خلاصه ثبت:', 'Summary:')} {tr('بخش', 'Department')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {getDepartmentMeta(effectiveDepartment, lang).name}
              </strong>{' '}
              · {tr('شرکت/شخص', 'Supplier')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{trimmedCompany || '—'}</strong>{' '}
              {matchedCompany ? tr('(موجود)', '(existing)') : tr('(جدید)', '(new)')} ·{' '}
              {tr('شماره ترتیبی بعدی:', 'Next serial #:')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{formatNumber(nextSerialNumber)}</strong>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => resetToInput(false)}
                disabled={saving}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('بازگشت و ویرایش متن / عکس', 'Back to Edit Source')}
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
                    ? tr('در حال ثبت...', 'Saving...')
                    : matchedCompany
                      ? tr('ثبت فاکتور برای همین شرکت', 'Save Factor to Supplier')
                      : tr('ساخت شرکت جدید و ثبت فاکتور', 'Create Supplier & Save Factor')}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* DONE STAGE */}
        {stage === 'done' && result && (
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center dark:border-emerald-800/80 dark:bg-emerald-950/50">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-2 text-base font-bold text-emerald-900 dark:text-emerald-200">
                {tr('فاکتور با موفقیت ثبت شد', 'Factor Imported Successfully')}
              </h3>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
                {tr('شماره ترتیبی فاکتور:', 'Factor Serial #:')}{' '}
                <strong className="tabular-nums">{formatNumber(result.serialNumber)}</strong>
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">{tr('بخش', 'Department')}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {getDepartmentMeta(result.department, lang).name}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">{tr('شرکت / شخص', 'Supplier')}</span>
                <span className="text-end font-semibold text-slate-900 dark:text-slate-100">
                  {result.companyName}
                  <span
                    className={`ms-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      result.createdCompany
                        ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {result.createdCompany
                      ? tr('شرکت جدید ساخته شد', 'New Supplier Created')
                      : tr('شرکت موجود', 'Existing Supplier')}
                  </span>
                </span>
              </div>
              {draft && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{tr('تاریخ', 'Date')}</span>
                    <span className="text-end text-slate-800 dark:text-slate-200">{formatDateShort(draft.date)}</span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{tr('مبلغ کل', 'Total Amount')}</span>
                    <span className="text-end font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatMoney(parseAmountInput(draft.totalAmount) || 0)}
                    </span>
                  </div>
                  {draft.items && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                        {tr('اقلام', 'Items')}
                      </span>
                      <span className="text-end text-xs leading-5 text-slate-700 dark:text-slate-200">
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
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('ثبت فاکتور بعدی', 'Import Another Factor')}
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
                {tr('مشاهده فاکتورهای این شرکت', 'View Supplier Factors')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
