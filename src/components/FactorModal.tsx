import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  type DepartmentId,
  type Factor,
  type FactorDirection,
  type ReceiptImage,
} from '../types';
import {
  formatBytes,
  formatDateJalali,
  formatNumber,
  formatRial,
  roundCurrency,
  todayISO,
} from '../lib/format';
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
import { getDirectionOptionLabel, useLang } from '../lib/i18n';

interface FactorModalProps {
  open: boolean;
  department: DepartmentId;
  companyName: string;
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
  editingFactor,
  serialNumber,
  autoOpenScan = false,
  autoOpenText = false,
  onClose,
  onOpenSettings,
  onSave,
}: FactorModalProps) {
  const { lang, isFa, tr } = useLang();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const manualTextRef = useRef<HTMLTextAreaElement | null>(null);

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
  const isMed = department === 'medicine';

  useEffect(() => {
    if (!open) return;
    if (editingFactor) {
      setFactorNumber(editingFactor.factorNumber);
      setDate(editingFactor.date);
      setItems(editingFactor.items);
      setDirection(editingFactor.direction);
      setTotalAmount(editingFactor.totalAmount.toFixed(0));
      setNotes(editingFactor.notes);
    } else {
      setFactorNumber('');
      setDate(todayISO());
      setItems('');
      setDirection('we_owe');
      setTotalAmount('');
      setNotes('');
    }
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
  }, [open, editingFactor, autoOpenScan, autoOpenText]);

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

        <form onSubmit={(e) => void handleSubmit(e)} className="max-h-[82vh] space-y-4 overflow-y-auto p-5">
          {/* Smart Photo Scanner Box */}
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

            {/* Attached photo checkbox */}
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
                  title={tr('دور انداختن عکس', 'Discard photo')}
                >
                  {tr('حذف', 'Remove')}
                </button>
              </div>
            )}

            {/* Existing receipt indicator when editing */}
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

          {/* Manual text entry */}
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
            <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
              {tr(
                'متن فاکتور را از پیامک، واتساپ، برنامه اسکنر یا هر جای دیگر کپی کنید و اینجا بچسبانید؛ حتی اگر متن شلوغ و پر از مطالب نامربوط باشد. سپس دکمه زیر را بزنید تا فیلدهای قابل تشخیص (شماره فاکتور، تاریخ، مبلغ، اقلام و یادداشت) به‌طور خودکار پر شوند.',
                'Paste raw invoice text from SMS, WhatsApp, or OCR tools—even if messy. Click below to auto-fill factor number, date, total amount, items, and notes.'
              )}
              {!apiKey && (
                <>
                  {' '}
                  {tr('برای تحلیل هوشمند متن‌های شلوغ،', 'For smart AI extraction on cluttered text,')}{' '}
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-semibold text-teal-700 underline hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
                  >
                    {tr('سرویس هوش مصنوعی را در تنظیمات تنظیم کنید', 'configure an AI provider in Settings')}
                  </button>
                  .
                </>
              )}
            </p>
            <textarea
              id="manual-text-input"
              ref={manualTextRef}
              rows={4}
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
                'مثلاً:\nسلام، فاکتور خرید امروز:\nفروشنده: پخش داروی آپکس\nتاریخ: ۱۴۰۵/۱۰/۰۶\n۳۰ بسته ایبوپروفن ۴۰۰ + ۲۰ بسته سرم نمکی\nجمع کل: ۲٬۵۰۰٬۰۰۰ تومان\nلطفاً زودتر واریز کنید. با تشکر',
                'e.g.\nInvoice #INV-2041\nSupplier: Apex Pharma\nDate: 2026-12-27\nItems: Ibuprofen 400mg (30 packs), Saline 500ml (20 bags)\nTotal: 2,500,000 Toman'
              )}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                id="parse-manual-btn"
                onClick={() => void handleParseManualText()}
                disabled={scanning || manualBusy || !manualText.trim()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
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
                      ? tr('تحلیل متن با هوش مصنوعی و پر کردن فیلدها', 'Extract with AI & Auto-fill')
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

          {companyMismatch && detectedCompany && (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-slate-700 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              {tr('تأمین‌کننده تشخیص‌داده‌شده:', 'Detected supplier:')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{detectedCompany}</strong> —{' '}
              {tr('شرکت فعلی:', 'Current company:')}{' '}
              <strong className="text-slate-900 dark:text-slate-100">{companyName}</strong>
            </p>
          )}

          {/* Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-date" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('تاریخ', 'Date')} <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="fa-date"
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  clearHighlight('date');
                }}
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                  aiFields.has('date') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                }`}
              />
              {isFa && date && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  شمسی: {formatDateJalali(date)}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fa-num" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('شماره فاکتور', 'Factor / Invoice Number')}
              </label>
              <input
                id="fa-num"
                type="text"
                value={factorNumber}
                onChange={(e) => {
                  setFactorNumber(e.target.value);
                  clearHighlight('factorNumber');
                }}
                placeholder={tr('مثلاً: INV-2041', 'e.g. INV-2041')}
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                  aiFields.has('factorNumber') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-total" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('مبلغ کل (تومان)', 'Total Amount (Toman)')} <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="fa-total"
                type="number"
                step="1"
                min="0"
                required
                value={totalAmount}
                onChange={(e) => {
                  setTotalAmount(e.target.value);
                  clearHighlight('totalAmount');
                }}
                placeholder="0"
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                  aiFields.has('totalAmount') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                }`}
              />
              {Number(totalAmount) > 0 && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {tr('معادل ریالی:', 'Rial equiv:')} {formatRial(Number(totalAmount))}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fa-dir" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('جهت فاکتور', 'Direction')}
              </label>
              <select
                id="fa-dir"
                value={direction}
                onChange={(e) => setDirection(e.target.value as FactorDirection)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
              >
                <option value="we_owe">{getDirectionOptionLabel('we_owe', lang)}</option>
                <option value="they_owe">{getDirectionOptionLabel('they_owe', lang)}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fa-items" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('محصولات / اقلام خریداری‌شده', 'Products / Purchased Items')}
            </label>
            <textarea
              id="fa-items"
              rows={3}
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
              className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                aiFields.has('items') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
              }`}
            />
          </div>

          <div>
            <label htmlFor="fa-notes" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('یادداشت (اختیاری)', 'Notes (optional)')}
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
              className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
                aiFields.has('notes') ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
              }`}
            />
          </div>

          {formError && <p className="text-sm font-medium text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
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
                isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
              }`}
            >
              {saving
                ? tr('در حال ذخیره...', 'Saving...')
                : editingFactor
                  ? tr('ذخیره تغییرات', 'Save Changes')
                  : tr('ذخیره فاکتور', 'Save Factor')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
