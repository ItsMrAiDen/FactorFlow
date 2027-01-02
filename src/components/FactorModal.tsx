import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pill,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  type Company,
  type DepartmentId,
  type Factor,
  type FactorComputed,
  type FactorDirection,
  type ReceiptImage,
} from '../types';
import { useCurrency } from '../lib/currency';
import { findSimilarFactors } from '../lib/duplicates';
import {
  formatBytes,
  formatDateJalali,
  formatNumber,
  roundCurrency,
  todayISO,
} from '../lib/format';
import { handleRapidFormKeyDown } from '../lib/keyboardNav';
import { AmountInput } from './AmountInput';
import { JalaliDateInput } from './JalaliDateInput';
import {
  getParsedFieldLabel,
  parseFactorText,
  type ParsedFactorText,
} from '../lib/factorTextParser';
import {
  getAiConfig,
  getProviderMeta,
  isAiProviderConfigured,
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

interface FactorModalProps {
  open: boolean;
  department: DepartmentId;
  companyName: string;
  companyId?: string;
  /** All companies across departments (enables moving a factor across departments/companies). */
  companies?: Company[];
  /** Existing factors across the store for duplicate/similar warnings. */
  allFactors?: FactorComputed[];
  editingFactor: Factor | null;
  /** Sequential number this factor has (when editing) or will receive (when adding). */
  serialNumber: number;
  autoOpenScan?: boolean;
  /** Focus the pasted-text box when the dialog opens. */
  autoOpenText?: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onSave: (
    data: {
      factorNumber: string;
      date: string;
      items: string;
      direction: FactorDirection;
      totalAmount: number;
      notes: string;
      department?: DepartmentId;
      companyId?: string;
    },
    receipt: ReceiptImage | null,
    removeExistingReceipt: boolean
  ) => Promise<void>;
}

type HighlightableField = 'factorNumber' | 'date' | 'totalAmount' | 'items' | 'notes';

export function FactorModal({
  open,
  department,
  companyName,
  companyId,
  companies = [],
  allFactors = [],
  editingFactor,
  serialNumber,
  autoOpenScan = false,
  autoOpenText = false,
  onClose,
  onOpenSettings,
  onSave,
}: FactorModalProps) {
  const { lang, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const manualTextRef = useRef<HTMLTextAreaElement | null>(null);

  const [selectedDept, setSelectedDept] = useState<DepartmentId>(department);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(companyId ?? '');
  const [photoPanelOpen, setPhotoPanelOpen] = useState(false);
  const [textPanelOpen, setTextPanelOpen] = useState(false);

  const [factorNumber, setFactorNumber] = useState('');
  const [date, setDate] = useState(todayISO());
  const [items, setItems] = useState('');
  const [direction, setDirection] = useState<FactorDirection>('we_owe');
  const [totalAmount, setTotalAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [aiFields, setAiFields] = useState<Set<HighlightableField>>(new Set());
  const [detectedCompany, setDetectedCompany] = useState('');

  const [compressedAttachment, setCompressedAttachment] = useState<CompressedImage | null>(null);
  const [attachPhoto, setAttachPhoto] = useState(true);
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [scanError, setScanError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [manualText, setManualText] = useState('');
  const [manualStatus, setManualStatus] = useState('');
  const [manualError, setManualError] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const aiConfig = getAiConfig();
  const providerMeta = getProviderMeta(aiConfig.provider);
  const apiKey = isAiProviderConfigured(aiConfig);
  const isMed = selectedDept === 'medicine';

  const deptCompanies = useMemo(
    () => companies.filter((c) => c.department === selectedDept),
    [companies, selectedDept]
  );

  const activeCompanyName = useMemo(() => {
    if (selectedCompanyId) {
      const found = companies.find((c) => c.id === selectedCompanyId);
      if (found) return found.name;
    }
    return companyName;
  }, [companies, selectedCompanyId, companyName]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of companies) map.set(c.id, c.name);
    return map;
  }, [companies]);

  const similarMatches = useMemo(
    () =>
      findSimilarFactors(
        {
          factorNumber,
          date,
          totalAmount: Number(totalAmount) || 0,
          companyId: selectedCompanyId || companyId || editingFactor?.companyId,
        },
        allFactors,
        editingFactor?.id
      ),
    [factorNumber, date, totalAmount, selectedCompanyId, companyId, allFactors, editingFactor]
  );

  useEffect(() => {
    if (!open) return;
    if (editingFactor) {
      setSelectedDept(editingFactor.department);
      setSelectedCompanyId(editingFactor.companyId);
      setFactorNumber(editingFactor.factorNumber);
      setDate(editingFactor.date);
      setItems(editingFactor.items);
      setDirection(editingFactor.direction);
      setTotalAmount(editingFactor.totalAmount.toFixed(0));
      setNotes(editingFactor.notes);
    } else {
      setSelectedDept(department);
      setSelectedCompanyId(companyId ?? '');
      setFactorNumber('');
      setDate(todayISO());
      setItems('');
      setDirection('we_owe');
      setTotalAmount('');
      setNotes('');
    }
    setPhotoPanelOpen(Boolean(autoOpenScan && !editingFactor));
    setTextPanelOpen(Boolean(autoOpenText && !editingFactor));
    setAiFields(new Set());
    setDetectedCompany('');
    setCompressedAttachment(null);
    setAttachPhoto(true);
    setRemoveExistingReceipt(false);
    setScanning(false);
    setScanStatus('');
    setScanError('');
    setFormError('');
    setManualText('');
    setManualStatus('');
    setManualError('');
    setManualBusy(false);

    if (autoOpenScan && !editingFactor) {
      const t = setTimeout(() => {
        fileInputRef.current?.click();
      }, 150);
      return () => clearTimeout(t);
    }
    if (autoOpenText && !editingFactor) {
      const t = setTimeout(() => {
        manualTextRef.current?.scrollIntoView({ block: 'center' });
        manualTextRef.current?.focus();
      }, 150);
      return () => clearTimeout(t);
    }
  }, [open, editingFactor, department, companyId, autoOpenScan, autoOpenText]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !scanning && !manualBusy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, scanning, manualBusy, onClose]);

  if (!open) return null;

  const clearHighlight = (field: HighlightableField) => {
    setAiFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const handleParseManualText = async () => {
    const text = manualText.trim();
    if (!text) return;
    setManualBusy(true);
    setManualError('');
    setManualStatus('');

    const highlight = new Set<HighlightableField>();
    const applied: string[] = [];
    let company = '';
    const sep = tr('، ', ', ');

    try {
      const cfg = getAiConfig();
      if (isAiProviderConfigured(cfg)) {
        try {
          const ext = await extractFactorFromTextWithAi(text, department, cfg);
          if (ext.factorNumber) {
            setFactorNumber(ext.factorNumber);
            highlight.add('factorNumber');
            applied.push(getParsedFieldLabel('factorNumber', lang));
          }
          if (ext.date) {
            setDate(ext.date);
            highlight.add('date');
            applied.push(getParsedFieldLabel('date', lang));
          }
          if (ext.totalAmount !== null) {
            setTotalAmount(String(roundCurrency(ext.totalAmount)));
            highlight.add('totalAmount');
            applied.push(getParsedFieldLabel('totalAmount', lang));
          }
          if (ext.items) {
            setItems(ext.items);
            highlight.add('items');
            applied.push(getParsedFieldLabel('items', lang));
          }
          if (ext.notes) {
            setNotes(ext.notes);
            highlight.add('notes');
            applied.push(getParsedFieldLabel('notes', lang));
          }
          if (ext.direction) {
            setDirection(ext.direction);
            applied.push(getParsedFieldLabel('direction', lang));
          }
          company = ext.companyName;

          setAiFields(highlight);
          setDetectedCompany(company);
          setFormError('');
          setManualStatus(
            applied.length > 0 || company
              ? tr(
                  `تحلیل با هوش مصنوعی انجام شد.${applied.length > 0 ? ` فیلدهای پر شده: ${applied.join(sep)}.` : ''}${
                    company ? ` تأمین‌کننده تشخیص‌داده‌شده: ${company}.` : ''
                  } لطفاً مقادیر را بررسی و در صورت نیاز ویرایش کنید.`,
                  `AI extraction complete.${applied.length > 0 ? ` Filled: ${applied.join(sep)}.` : ''}${
                    company ? ` Detected supplier: ${company}.` : ''
                  } Please review before saving.`
                )
              : tr(
                  'هوش مصنوعی اطلاعات واضحی در این متن پیدا نکرد. می‌توانید فیلدها را دستی پر کنید.',
                  'No clear invoice fields found in this text. You can enter fields manually.'
                )
          );
          return;
        } catch (err) {
          setManualError(
            tr(
              `تحلیل با هوش مصنوعی ناموفق بود: ${describeAiError(err)} تحلیل ساده انجام شد؛ لطفاً مقادیر را با دقت بررسی کنید.`,
              `AI analysis failed: ${describeAiError(err)} Basic local parsing was used instead; please double-check the fields.`
            )
          );
        }
      }

      const parsed: ParsedFactorText = parseFactorText(text);

      if (parsed.factorNumber) {
        setFactorNumber(parsed.factorNumber);
        highlight.add('factorNumber');
        applied.push(getParsedFieldLabel('factorNumber', lang));
      }
      if (parsed.date) {
        setDate(parsed.date);
        highlight.add('date');
        applied.push(getParsedFieldLabel('date', lang));
      }
      if (parsed.totalAmount !== undefined) {
        setTotalAmount(String(roundCurrency(parsed.totalAmount)));
        highlight.add('totalAmount');
        applied.push(getParsedFieldLabel('totalAmount', lang));
      }
      if (parsed.items) {
        setItems(parsed.items);
        highlight.add('items');
        applied.push(getParsedFieldLabel('items', lang));
      }
      if (parsed.notes) {
        setNotes(parsed.notes);
        highlight.add('notes');
        applied.push(getParsedFieldLabel('notes', lang));
      }
      if (parsed.direction) {
        setDirection(parsed.direction);
        applied.push(getParsedFieldLabel('direction', lang));
      }
      company = parsed.companyName ?? '';

      setAiFields(highlight);
      setDetectedCompany(company);
      setFormError('');

      if (applied.length === 0 && !company) {
        if (!isAiProviderConfigured(cfg)) {
          setManualError(
            tr(
              'هیچ فیلدی از این متن تشخیص داده نشد. متن را با برچسب‌هایی مثل «شماره فاکتور:»، «تاریخ:»، «مبلغ کل:» و «اقلام:» وارد کنید، فیلدها را دستی پر کنید یا برای تحلیل متن‌های شلوغ، سرویس هوش مصنوعی را در تنظیمات فعال کنید.',
              'Could not extract fields from this text. Format with labels (Invoice #:, Date:, Total:, Items:) or configure an AI provider in Settings for smart extraction.'
            )
          );
        }
        return;
      }

      const parts: string[] = [];
      if (applied.length > 0) {
        parts.push(
          tr(`فیلدهای پر شده: ${applied.join(sep)}.`, `Filled fields: ${applied.join(sep)}.`)
        );
      }
      if (company) {
        parts.push(
          tr(`تأمین‌کننده تشخیص‌داده‌شده: ${company}.`, `Detected supplier: ${company}.`)
        );
      }
      setManualStatus(
        `${parts.join(' ')} ${tr(
          'لطفاً مقادیر را بررسی و در صورت نیاز ویرایش کنید.',
          'Please verify and edit values if needed.'
        )}`
      );
    } finally {
      setManualBusy(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError('');
    setScanStatus(tr('در حال فشرده‌سازی عکس...', 'Compressing image...'));
    setScanning(true);

    try {
      const [forScan, forStore] = await Promise.all([
        compressForScan(file),
        compressForStorage(file, 120 * 1024),
      ]);
      setCompressedAttachment(forStore);
      setAttachPhoto(true);
      setRemoveExistingReceipt(false);

      const cfg = getAiConfig();
      if (!isAiProviderConfigured(cfg)) {
        setScanStatus(
          tr(
            `عکس پیوست شد (${formatBytes(forStore.sizeBytes)}). برای فعال شدن اسکن خودکار، یک سرویس هوش مصنوعی در تنظیمات اضافه کنید.`,
            `Photo attached (${formatBytes(forStore.sizeBytes)}). Configure an AI provider in Settings to enable auto-scanning.`
          )
        );
        setScanning(false);
        return;
      }

      const activeName = getProviderMeta(cfg.provider).shortName;
      setScanStatus(
        tr(
          `در حال خواندن فاکتور با ${activeName}...`,
          `Reading invoice with ${activeName}...`
        )
      );
      const extracted = await extractFactorWithAi(forScan, department, cfg);
      const highlighted = new Set<HighlightableField>();

      if (extracted.factorNumber) {
        setFactorNumber(extracted.factorNumber);
        highlighted.add('factorNumber');
      }
      if (extracted.date) {
        setDate(extracted.date);
        highlighted.add('date');
      }
      if (extracted.totalAmount !== null) {
        setTotalAmount(String(roundCurrency(extracted.totalAmount)));
        highlighted.add('totalAmount');
      }
      if (extracted.itemSummary) {
        setItems(extracted.itemSummary);
        highlighted.add('items');
      }
      if (extracted.notes) {
        setNotes(extracted.notes);
        highlighted.add('notes');
      }

      setAiFields(highlighted);
      setDetectedCompany(extracted.companyName);
      setScanStatus(
        highlighted.size > 0
          ? tr(
              `${formatNumber(highlighted.size)} فیلد به‌صورت خودکار پر شد. لطفاً ورودی‌های هایلایت‌شده را پیش از ذخیره بررسی کنید.`,
              `Auto-filled ${highlighted.size} fields. Please review highlighted inputs before saving.`
            )
          : tr(
              'اسکن تمام شد، اما هیچ فیلدی به‌طور واضح تشخیص داده نشد. می‌توانید آن‌ها را دستی وارد کنید.',
              'Scan completed, but no clear fields were detected. You can fill them manually.'
            )
      );
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : tr(
              'پردازش عکس ناموفق بود. می‌توانید جزئیات را دستی وارد کنید.',
              'Image processing failed. You can fill details manually.'
            )
      );
      setScanStatus('');
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numTotal = roundCurrency(Number(totalAmount));
    if (!Number.isFinite(numTotal) || numTotal < 0) {
      setFormError(
        tr('مبلغ کل معتبری به تومان وارد کنید.', 'Enter a valid total amount in Toman.')
      );
      return;
    }
    if (!date) {
      setFormError(tr('لطفاً تاریخ فاکتور را انتخاب کنید.', 'Select a factor date.'));
      return;
    }
    if (!factorNumber.trim() && !items.trim()) {
      setFormError(
        tr(
          'شماره فاکتور یا خلاصه‌ای از اقلام خریداری‌شده را وارد کنید.',
          'Enter a factor number or a summary of purchased items.'
        )
      );
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      let receiptPayload: ReceiptImage | null = null;
      if (compressedAttachment && attachPhoto) {
        receiptPayload = {
          id: editingFactor?.id ?? '',
          department,
          dataUrl: compressedAttachment.dataUrl,
          sizeBytes: compressedAttachment.sizeBytes,
          width: compressedAttachment.width,
          height: compressedAttachment.height,
          updatedAt: new Date().toISOString(),
        };
      }
      await onSave(
        {
          factorNumber: factorNumber.trim(),
          date,
          items: items.trim(),
          direction,
          totalAmount: numTotal,
          notes: notes.trim(),
          department: selectedDept,
          companyId: selectedCompanyId || companyId || editingFactor?.companyId,
        },
        receiptPayload,
        removeExistingReceipt && !receiptPayload
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : tr('ذخیره فاکتور ناموفق بود.', 'Failed to save factor.'));
    } finally {
      setSaving(false);
    }
  };

  const companyMismatch =
    detectedCompany &&
    companyName &&
    !companyName.toLowerCase().includes(detectedCompany.toLowerCase()) &&
    !detectedCompany.toLowerCase().includes(companyName.toLowerCase());

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 dark:bg-slate-950/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="factor-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !scanning && !manualBusy) onClose();
      }}
    >
      <div className="my-4 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
          <div>
            <h2 id="factor-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              {editingFactor
                ? tr('ویرایش فاکتور', 'Edit Factor')
                : tr('افزودن فاکتور جدید', 'Add New Factor')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {companyName}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
              <span>
                {tr('شماره ترتیبی فاکتور:', 'Serial #:')} {formatNumber(serialNumber)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || scanning || manualBusy}
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label={tr('بستن', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          onKeyDown={handleRapidFormKeyDown}
          className="max-h-[82vh] space-y-3.5 overflow-y-auto p-4 sm:p-5"
        >
          {/* Rapid-Entry Fields FIRST (Date auto-focused on Day!) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-date" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('تاریخ (شمسی)', 'Date (Jalali)')} <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <JalaliDateInput
                id="fa-date"
                required
                autoFocusDay={!editingFactor && !autoOpenScan && !autoOpenText}
                highlight={aiFields.has('date')}
                value={date}
                onChange={(iso) => {
                  setDate(iso);
                  clearHighlight('date');
                }}
              />
            </div>

            <div>
              <label htmlFor="fa-num" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('شماره فاکتور (چاپی روی برگه)', 'Factor / Invoice Number')}
              </label>
              <input
                id="fa-num"
                type="text"
                dir="ltr"
                value={factorNumber}
                onChange={(e) => {
                  setFactorNumber(e.target.value);
                  clearHighlight('factorNumber');
                }}
                placeholder={tr('مثلاً: 80710', 'e.g. 80710')}
                className={`w-full rounded-lg border px-3 py-2 text-start text-sm font-bold text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                  aiFields.has('factorNumber')
                    ? 'ai-filled'
                    : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                }`}
              />
              <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                {tr(
                  'مرتب‌سازی اصلی بر اساس این شماره است · کلید Enter نامپد و پیکان‌ها بین کادرها جابه‌جا می‌شوند.',
                  'Primary sort uses Invoice # · Numpad Enter & arrow keys move between fields.'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-total" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('مبلغ کل فاکتور', 'Total Amount')} <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <AmountInput
                id="fa-total"
                required
                highlight={aiFields.has('totalAmount')}
                value={totalAmount}
                onChange={(val) => {
                  setTotalAmount(val);
                  clearHighlight('totalAmount');
                }}
              />
            </div>

            <div>
              <label htmlFor="fa-dir" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('جهت فاکتور', 'Direction')}
              </label>
              <select
                id="fa-dir"
                value={direction}
                onChange={(e) => setDirection(e.target.value as FactorDirection)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
              >
                <option value="we_owe">{getDirectionOptionLabel('we_owe', lang)}</option>
                <option value="they_owe">{getDirectionOptionLabel('they_owe', lang)}</option>
              </select>
            </div>
          </div>

          {/* Duplicate / Similar Factor Warning */}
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
                      `Similar / Duplicate Factor Warning (${similarMatches.length} match${similarMatches.length > 1 ? 'es' : ''})`
                    )}
                  </p>
                  <ul className="space-y-0.5 text-[11px] leading-5">
                    {similarMatches.slice(0, 3).map((m) => (
                      <li key={m.factor.id} className="truncate">
                        <strong className="tabular-nums">
                          {m.factor.factorNumber ? m.factor.factorNumber : `#${formatNumber(m.factor.serialNumber)}`}
                        </strong>
                        {companyNameById.get(m.factor.companyId)
                          ? ` · ${companyNameById.get(m.factor.companyId)}`
                          : ''}
                        {` · ${formatDateJalali(m.factor.date)} · ${formatPrimary(m.factor.totalAmount)}`}
                        <span className="ms-1 opacity-80">
                          (
                          {m.reasons
                            .map((r) =>
                              r === 'factorNumber'
                                ? tr('شماره فاکتور یکسان', 'same invoice #')
                                : r === 'sameAmountAndDate'
                                  ? tr('مبلغ و تاریخ یکسان', 'same amount & date')
                                  : tr('مبلغ یکسان', 'same amount')
                            )
                            .join('، ')}
                          )
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] opacity-80">
                    {tr(
                      'اگر عمدی است می‌توانید ثبت را ادامه دهید.',
                      'You can still save if this entry is intentional.'
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Editable Department & Company Switcher */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {tr('بخش فاکتور (قابل تغییر)', 'Department (Editable)')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['medicine', 'cosmetics'] as const).map((dept) => {
                  const active = selectedDept === dept;
                  const Icon = dept === 'medicine' ? Pill : Sparkles;
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => {
                        setSelectedDept(dept);
                        const matchInDept = companies.find(
                          (c) =>
                            c.department === dept &&
                            c.name.trim().toLowerCase() === activeCompanyName.trim().toLowerCase()
                        );
                        setSelectedCompanyId(matchInDept ? matchInDept.id : '');
                      }}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? dept === 'medicine'
                            ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                            : 'border-rose-700 bg-rose-700 text-white dark:border-rose-500 dark:bg-rose-600'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{getDepartmentMeta(dept, lang).shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {editingFactor && deptCompanies.length > 0 && (
              <div>
                <label
                  htmlFor="fa-company-move"
                  className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  {tr('شرکت / تأمین‌کننده', 'Company / Supplier')}
                </label>
                <select
                  id="fa-company-move"
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {!selectedCompanyId && (
                    <option value="">
                      {tr(
                        `ساخت خودکار «${activeCompanyName}» در این بخش`,
                        `Auto-create "${activeCompanyName}" here`
                      )}
                    </option>
                  )}
                  {deptCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="fa-items" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('محصولات / اقلام خریداری‌شده', 'Products / Purchased Items')}
            </label>
            <textarea
              id="fa-items"
              rows={2}
              value={items}
              onChange={(e) => {
                setItems(e.target.value);
                clearHighlight('items');
              }}
              placeholder={
                isMed
                  ? tr(
                      'مثلاً: آموکسی‌سیلین ۵۰۰ میلی‌گرم (۴۰ جعبه)، ایبوپروفن ۴۰۰ میلی‌گرم (۳۰ بسته)...',
                      'e.g. Amoxicillin 500mg (40 boxes), Ibuprofen 400mg (30 packs)...'
                    )
                  : tr(
                      'مثلاً: ضدآفتاب SPF 50 (۲۴ عدد)، شوینده صورت (۳۶ عدد)، بالم لب...',
                      'e.g. Sunscreen SPF 50 (24 pcs), Facial cleanser (36 pcs), Lip balm...'
                    )
              }
              className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                aiFields.has('items') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
              }`}
            />
          </div>

          <div>
            <label htmlFor="fa-notes" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('یادداشت (اختیاری — فاکتورهای یادداشت‌دار قرمز نمایش داده می‌شوند)', 'Notes (optional — noted factors highlight in red)')}
            </label>
            <textarea
              id="fa-notes"
              rows={2}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clearHighlight('notes');
              }}
              placeholder={tr(
                'تخفیف، مالیات، تاریخ انقضا، سررسید چک...',
                'Discounts, tax, expiry date, check due date...'
              )}
              className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                aiFields.has('notes') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
              }`}
            />
          </div>

          {/* Collapsible Smart Photo & Text Scanner Toggles */}
          <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-expanded={photoPanelOpen}
                onClick={() => setPhotoPanelOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  photoPanelOpen || compressedAttachment || editingFactor?.hasReceipt
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{tr('اسکنر هوشمند عکس / پیوست رسید', 'Photo Scanner / Receipt')}</span>
                {(compressedAttachment || (editingFactor?.hasReceipt && !removeExistingReceipt)) && (
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                )}
                {photoPanelOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                aria-expanded={textPanelOpen}
                onClick={() => setTextPanelOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  textPanelOpen
                    ? 'border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{tr('ورود از متن فاکتور (بدون عکس)', 'Extract from Invoice Text')}</span>
                {textPanelOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {photoPanelOpen && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className={`h-4 w-4 ${apiKey ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'}`} />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {tr('اسکنر هوشمند عکس', 'Smart Photo Scanner')}{' '}
                      {apiKey
                        ? tr(`(آماده با ${providerMeta.shortName})`, `(${providerMeta.shortName} Ready)`)
                        : tr('(حالت دستی عکس)', '(Manual Photo Mode)')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleFileSelected(e)}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => void handleFileSelected(e)}
                    />
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={scanning}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{tr('گرفتن عکس', 'Take Photo')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={scanning}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{tr('بارگذاری تصویر', 'Upload Image')}</span>
                    </button>
                  </div>
                </div>

                {!apiKey && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    {tr(
                      'هنوز سرویس هوش مصنوعی تنظیم نشده است. می‌توانید عکس رسید را به‌صورت دستی پیوست کنید یا',
                      'No AI provider configured yet. You can still attach photos manually or'
                    )}{' '}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="font-semibold text-teal-700 underline hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
                    >
                      {tr(
                        'تنظیمات را برای فعال‌سازی اسکن خودکار باز کنید',
                        'open Settings to enable AI scanning'
                      )}
                    </button>
                    .
                  </p>
                )}

                {scanning && (
                  <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{scanStatus}</span>
                  </div>
                )}

                {!scanning && scanStatus && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                    <span>{scanStatus}</span>
                  </div>
                )}

                {scanError && (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300">
                    {scanError}
                  </p>
                )}

                {compressedAttachment && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={attachPhoto}
                        onChange={(e) => setAttachPhoto(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                      />
                      <span>
                        {tr(
                          `ذخیره نسخه فشرده‌شده رسید (${formatBytes(compressedAttachment.sizeBytes)})`,
                          `Save compressed receipt copy (${formatBytes(compressedAttachment.sizeBytes)})`
                        )}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCompressedAttachment(null)}
                      className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    >
                      {tr('حذف', 'Remove')}
                    </button>
                  </div>
                )}

                {editingFactor?.hasReceipt && !compressedAttachment && !removeExistingReceipt && (
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <ImageIcon className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      {tr('عکس رسید پیوست شده است', 'Receipt photo attached')}
                      {editingFactor.receiptSizeBytes
                        ? ` (${formatBytes(editingFactor.receiptSizeBytes)})`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRemoveExistingReceipt(true)}
                      className="inline-flex items-center gap-1 font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {tr('حذف', 'Remove')}
                    </button>
                  </div>
                )}
                {removeExistingReceipt && !compressedAttachment && (
                  <p className="mt-2 text-xs text-red-700 dark:text-red-400">
                    {tr(
                      'عکس رسید موجود هنگام ذخیره حذف می‌شود.',
                      'Existing receipt photo will be deleted when saved.'
                    )}{' '}
                    <button
                      type="button"
                      onClick={() => setRemoveExistingReceipt(false)}
                      className="font-semibold underline"
                    >
                      {tr('بازگردانی', 'Undo')}
                    </button>
                  </p>
                )}
              </div>
            )}

            {textPanelOpen && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center gap-2">
                  <FileText className={`h-4 w-4 ${isMed ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`} />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {tr('ورود فاکتور از متن (بدون عکس)', 'Extract from Invoice Text')}{' '}
                    {apiKey
                      ? tr('— تحلیل با هوش مصنوعی', '— AI Powered')
                      : tr('— تحلیل ساده', '— Basic Parser')}
                  </span>
                </div>
                <textarea
                  id="manual-text-input"
                  ref={manualTextRef}
                  rows={3}
                  dir="auto"
                  disabled={manualBusy}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:disabled:bg-slate-900"
                  value={manualText}
                  onChange={(e) => {
                    setManualText(e.target.value);
                    setManualError('');
                    setManualStatus('');
                  }}
                  placeholder={tr(
                    'متن فاکتور را از پیامک یا واتساپ بچسبانید...',
                    'Paste raw invoice text from SMS or WhatsApp...'
                  )}
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="parse-manual-btn"
                    onClick={() => void handleParseManualText()}
                    disabled={scanning || manualBusy || !manualText.trim()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                      isMed
                        ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                        : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                    }`}
                  >
                    {manualBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {manualBusy
                        ? tr('در حال تحلیل متن...', 'Analyzing text...')
                        : apiKey
                          ? tr('تحلیل متن با هوش مصنوعی', 'Extract with AI')
                          : tr('استخراج و پر کردن فیلدها', 'Parse & Auto-fill')}
                    </span>
                  </button>
                  {manualText && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualText('');
                        setManualError('');
                        setManualStatus('');
                      }}
                      disabled={scanning || manualBusy}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {tr('پاک کردن متن', 'Clear Text')}
                    </button>
                  )}
                </div>
                {manualError && (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300">
                    {manualError}
                  </p>
                )}
                {manualStatus && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                    <span>{manualStatus}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {companyMismatch && detectedCompany && (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-slate-700 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              {tr('تأمین‌کننده تشخیص‌داده‌شده:', 'Detected supplier:')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{detectedCompany}</strong> —{' '}
              {tr('شرکت فعلی:', 'Current company:')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{activeCompanyName}</strong>
            </p>
          )}

          {formError && <p className="text-sm font-medium text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {tr('Ctrl+Enter برای ذخیره سریع', 'Ctrl+Enter to save')}
            </span>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                disabled={saving || scanning || manualBusy}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('انصراف', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={saving || scanning || manualBusy}
                className={`rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                  isMed
                    ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                    : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                }`}
              >
                {saving
                  ? tr('در حال ذخیره...', 'Saving...')
                  : editingFactor
                    ? tr('ذخیره تغییرات', 'Save Changes')
                    : tr('ذخیره فاکتور', 'Save Factor')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
