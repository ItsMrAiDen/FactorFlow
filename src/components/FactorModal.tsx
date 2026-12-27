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
  DIRECTION_OPTION_LABELS,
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
  PARSED_FIELD_LABELS,
  parseFactorText,
  type ParsedFactorText,
} from '../lib/factorTextParser';
import {
  compressForScan,
  compressForStorage,
  describeGeminiError,
  extractFactorFromTextWithGemini,
  extractFactorWithGemini,
  getSavedGeminiKey,
  type CompressedImage,
} from '../lib/scanner';

interface FactorModalProps {
  open: boolean;
  department: DepartmentId;
  companyName: string;
  editingFactor: Factor | null;
  /** Sequential number this factor has (when editing) or will receive (when adding). */
  serialNumber: number;
  autoOpenScan?: boolean;
  /** Focus the pasted-text box when the dialog opens (used by "ورود متن فاکتور"). */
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

  const apiKey = getSavedGeminiKey();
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

  /**
   * Reads the pasted/typed invoice text and fills every form field it can
   * detect. When a Gemini key is configured, AI reads cluttered text and
   * ignores irrelevant parts; otherwise the simple local parser is used.
   * The user can review and edit the values before saving.
   */
  const handleParseManualText = async () => {
    const text = manualText.trim();
    if (!text) return;
    setManualBusy(true);
    setManualError('');
    setManualStatus('');

    const highlight = new Set<HighlightableField>();
    const applied: string[] = [];
    let company = '';

    try {
      const key = getSavedGeminiKey();
      if (key) {
        try {
          const ext = await extractFactorFromTextWithGemini(text, department, key);
          if (ext.factorNumber) {
            setFactorNumber(ext.factorNumber);
            highlight.add('factorNumber');
            applied.push(PARSED_FIELD_LABELS.factorNumber);
          }
          if (ext.date) {
            setDate(ext.date);
            highlight.add('date');
            applied.push(PARSED_FIELD_LABELS.date);
          }
          if (ext.totalAmount !== null) {
            setTotalAmount(String(roundCurrency(ext.totalAmount)));
            highlight.add('totalAmount');
            applied.push(PARSED_FIELD_LABELS.totalAmount);
          }
          if (ext.items) {
            setItems(ext.items);
            highlight.add('items');
            applied.push(PARSED_FIELD_LABELS.items);
          }
          if (ext.notes) {
            setNotes(ext.notes);
            highlight.add('notes');
            applied.push(PARSED_FIELD_LABELS.notes);
          }
          if (ext.direction) {
            setDirection(ext.direction);
            applied.push(PARSED_FIELD_LABELS.direction);
          }
          company = ext.companyName;

          setAiFields(highlight);
          setDetectedCompany(company);
          setFormError('');
          setManualStatus(
            applied.length > 0 || company
              ? `تحلیل با هوش مصنوعی انجام شد.${applied.length > 0 ? ` فیلدهای پر شده: ${applied.join('، ')}.` : ''}${
                  company ? ` تأمین‌کننده تشخیص‌داده‌شده: ${company}.` : ''
                } لطفاً مقادیر را بررسی و در صورت نیاز ویرایش کنید.`
              : 'هوش مصنوعی اطلاعات واضحی در این متن پیدا نکرد. می‌توانید فیلدها را دستی پر کنید.'
          );
          return;
        } catch (err) {
          // Fall through to the simple local parser below.
          setManualError(
            `تحلیل با هوش مصنوعی ناموفق بود: ${describeGeminiError(err)} تحلیل ساده انجام شد؛ لطفاً مقادیر را با دقت بررسی کنید.`
          );
        }
      }

      const parsed: ParsedFactorText = parseFactorText(text);

      if (parsed.factorNumber) {
        setFactorNumber(parsed.factorNumber);
        highlight.add('factorNumber');
        applied.push(PARSED_FIELD_LABELS.factorNumber);
      }
      if (parsed.date) {
        setDate(parsed.date);
        highlight.add('date');
        applied.push(PARSED_FIELD_LABELS.date);
      }
      if (parsed.totalAmount !== undefined) {
        setTotalAmount(String(roundCurrency(parsed.totalAmount)));
        highlight.add('totalAmount');
        applied.push(PARSED_FIELD_LABELS.totalAmount);
      }
      if (parsed.items) {
        setItems(parsed.items);
        highlight.add('items');
        applied.push(PARSED_FIELD_LABELS.items);
      }
      if (parsed.notes) {
        setNotes(parsed.notes);
        highlight.add('notes');
        applied.push(PARSED_FIELD_LABELS.notes);
      }
      if (parsed.direction) {
        setDirection(parsed.direction);
        applied.push(PARSED_FIELD_LABELS.direction);
      }
      company = parsed.companyName ?? '';

      setAiFields(highlight);
      setDetectedCompany(company);
      setFormError('');

      if (applied.length === 0 && !company) {
        if (!key) {
          setManualError(
            'هیچ فیلدی از این متن تشخیص داده نشد. متن را با برچسب‌هایی مثل «شماره فاکتور:»، «تاریخ:»، «مبلغ کل:» و «اقلام:» وارد کنید، فیلدها را دستی پر کنید یا برای تحلیل متن‌های شلوغ، کلید Gemini را در تنظیمات وارد کنید.'
          );
        }
        return;
      }

      const parts: string[] = [];
      if (applied.length > 0) parts.push(`فیلدهای پر شده: ${applied.join('، ')}.`);
      if (company) parts.push(`تأمین‌کننده تشخیص‌داده‌شده: ${company}.`);
      setManualStatus(`${parts.join(' ')} لطفاً مقادیر را بررسی و در صورت نیاز ویرایش کنید.`);
    } finally {
      setManualBusy(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError('');
    setScanStatus('در حال فشرده‌سازی عکس...');
    setScanning(true);

    try {
      const [forScan, forStore] = await Promise.all([
        compressForScan(file),
        compressForStorage(file, 120 * 1024),
      ]);
      setCompressedAttachment(forStore);
      setAttachPhoto(true);
      setRemoveExistingReceipt(false);

      const currentKey = getSavedGeminiKey();
      if (!currentKey) {
        setScanStatus(
          `عکس پیوست شد (${formatBytes(forStore.sizeBytes)}). برای فعال شدن اسکن خودکار، کلید API جمنای را در تنظیمات وارد کنید.`
        );
        setScanning(false);
        return;
      }

      setScanStatus('در حال خواندن فاکتور با Gemini...');
      const extracted = await extractFactorWithGemini(forScan, department, currentKey);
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
          ? `${formatNumber(highlighted.size)} فیلد به‌صورت خودکار پر شد. لطفاً ورودی‌های هایلایت‌شده را پیش از ذخیره بررسی کنید.`
          : 'اسکن تمام شد، اما هیچ فیلدی به‌طور واضح تشخیص داده نشد. می‌توانید آن‌ها را دستی وارد کنید.'
      );
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'پردازش عکس ناموفق بود. می‌توانید جزئیات را دستی وارد کنید.'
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
      setFormError('مبلغ کل معتبری به تومان وارد کنید.');
      return;
    }
    if (!date) {
      setFormError('لطفاً تاریخ فاکتور را انتخاب کنید.');
      return;
    }
    if (!factorNumber.trim() && !items.trim()) {
      setFormError('شماره فاکتور یا خلاصه‌ای از اقلام خریداری‌شده را وارد کنید.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      let receiptPayload: ReceiptImage | null = null;
      if (compressedAttachment && attachPhoto) {
        receiptPayload = {
          id: editingFactor?.id ?? '', // Filled in parent when creating new factor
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
      setFormError(err instanceof Error ? err.message : 'ذخیره فاکتور ناموفق بود.');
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
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="factor-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !scanning && !manualBusy) onClose();
      }}
    >
      <div className="my-4 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-4">
          <div>
            <h2 id="factor-modal-title" className="text-base font-bold text-slate-900">
              {editingFactor ? 'ویرایش فاکتور' : 'افزودن فاکتور جدید'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {companyName}
              <span className="mx-1.5 text-slate-300">·</span>
              <span>شماره ترتیبی فاکتور: {formatNumber(serialNumber)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || scanning || manualBusy}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="max-h-[82vh] space-y-4 overflow-y-auto p-5">
          {/* Smart Photo Scanner Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className={`h-4 w-4 ${apiKey ? 'text-amber-600' : 'text-slate-400'}`} />
                <span className="text-xs font-bold text-slate-800">
                  اسکنر هوشمند عکس {apiKey ? '(آماده با Gemini)' : '(حالت دستی عکس)'}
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>گرفتن عکس</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>بارگذاری تصویر</span>
                </button>
              </div>
            </div>

            {!apiKey && (
              <p className="mt-2 text-xs text-slate-600">
                هنوز کلید API جمنای تنظیم نشده است. می‌توانید عکس رسید را به‌صورت دستی پیوست کنید یا{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-semibold text-teal-700 underline hover:text-teal-800"
                >
                  تنظیمات را برای فعال‌سازی اسکن خودکار باز کنید
                </button>
                .
              </p>
            )}

            {scanning && (
              <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-teal-800">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{scanStatus}</span>
              </div>
            )}

            {!scanning && scanStatus && (
              <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{scanStatus}</span>
              </div>
            )}

            {scanError && (
              <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {scanError}
              </p>
            )}

            {/* Attached photo checkbox */}
            {compressedAttachment && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachPhoto}
                    onChange={(e) => setAttachPhoto(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    ذخیره نسخه فشرده‌شده رسید ({formatBytes(compressedAttachment.sizeBytes)})
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setCompressedAttachment(null)}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                  title="دور انداختن عکس"
                >
                  حذف
                </button>
              </div>
            )}

            {/* Existing receipt indicator when editing */}
            {editingFactor?.hasReceipt && !compressedAttachment && !removeExistingReceipt && (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                  عکس رسید پیوست شده است
                  {editingFactor.receiptSizeBytes
                    ? ` (${formatBytes(editingFactor.receiptSizeBytes)})`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setRemoveExistingReceipt(true)}
                  className="inline-flex items-center gap-1 font-medium text-red-600 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  حذف
                </button>
              </div>
            )}
            {removeExistingReceipt && !compressedAttachment && (
              <p className="mt-2 text-xs text-red-700">
                عکس رسید موجود هنگام ذخیره حذف می‌شود.{' '}
                <button
                  type="button"
                  onClick={() => setRemoveExistingReceipt(false)}
                  className="font-semibold underline"
                >
                  بازگردانی
                </button>
              </p>
            )}
          </div>

          {/* Manual text entry: paste factor text (instead of a photo) and fill the fields */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-2">
              <FileText className={`h-4 w-4 ${isMed ? 'text-teal-700' : 'text-rose-600'}`} />
              <span className="text-xs font-bold text-slate-800">
                ورود فاکتور از متن (بدون عکس) {apiKey ? '— تحلیل با هوش مصنوعی' : '— تحلیل ساده'}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              متن فاکتور را از پیامک، واتساپ، برنامه اسکنر یا هر جای دیگر کپی کنید و اینجا بچسبانید؛
              حتی اگر متن شلوغ و پر از مطالب نامربوط باشد. سپس دکمه زیر را بزنید تا فیلدهای قابل تشخیص
              (شماره فاکتور، تاریخ، مبلغ، اقلام و یادداشت) به‌طور خودکار پر شوند.
              {!apiKey && (
                <>
                  {' '}
                  برای تحلیل هوشمند متن‌های شلوغ،{' '}
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-semibold text-teal-700 underline hover:text-teal-800"
                  >
                    کلید Gemini را در تنظیمات وارد کنید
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
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              value={manualText}
              onChange={(e) => {
                setManualText(e.target.value);
                setManualError('');
                setManualStatus('');
              }}
              placeholder={
                'مثلاً:\nسلام، فاکتور خرید امروز:\nفروشنده: پخش داروی آپکس\nتاریخ: ۱۴۰۵/۱۰/۰۶\n۳۰ بسته ایبوپروفن ۴۰۰ + ۲۰ بسته سرم نمکی\nجمع کل: ۲٬۵۰۰٬۰۰۰ تومان\nلطفاً زودتر واریز کنید. با تشکر'
              }
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                id="parse-manual-btn"
                onClick={() => void handleParseManualText()}
                disabled={scanning || manualBusy || !manualText.trim()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {manualBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {manualBusy
                    ? 'در حال تحلیل متن...'
                    : apiKey
                      ? 'تحلیل متن با هوش مصنوعی و پر کردن فیلدها'
                      : 'استخراج و پر کردن فیلدها'}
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
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  پاک کردن متن
                </button>
              )}
            </div>
            {manualError && (
              <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
                {manualError}
              </p>
            )}
            {manualStatus && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{manualStatus}</span>
              </div>
            )}
          </div>

          {companyMismatch && detectedCompany && (
            <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-slate-700">
              تأمین‌کننده تشخیص‌داده‌شده: <strong className="text-slate-900">{detectedCompany}</strong>{' '}
              — شرکت فعلی: <strong className="text-slate-900">{companyName}</strong>
            </p>
          )}

          {/* Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-date" className="mb-1 block text-xs font-semibold text-slate-700">
                تاریخ <span className="text-red-500">*</span>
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
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none ${
                  aiFields.has('date') ? 'ai-filled' : 'border-slate-300'
                }`}
              />
              {date && (
                <p className="mt-1 text-[11px] text-slate-500">
                  شمسی: {formatDateJalali(date)}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fa-num" className="mb-1 block text-xs font-semibold text-slate-700">
                شماره فاکتور
              </label>
              <input
                id="fa-num"
                type="text"
                value={factorNumber}
                onChange={(e) => {
                  setFactorNumber(e.target.value);
                  clearHighlight('factorNumber');
                }}
                placeholder="مثلاً: INV-2041"
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none ${
                  aiFields.has('factorNumber') ? 'ai-filled' : 'border-slate-300'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fa-total" className="mb-1 block text-xs font-semibold text-slate-700">
                مبلغ کل (تومان) <span className="text-red-500">*</span>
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
                className={`w-full rounded-lg border px-3 py-2 text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none ${
                  aiFields.has('totalAmount') ? 'ai-filled' : 'border-slate-300'
                }`}
              />
              {Number(totalAmount) > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                  معادل ریالی: {formatRial(Number(totalAmount))}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fa-dir" className="mb-1 block text-xs font-semibold text-slate-700">
                جهت فاکتور
              </label>
              <select
                id="fa-dir"
                value={direction}
                onChange={(e) => setDirection(e.target.value as FactorDirection)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="we_owe">{DIRECTION_OPTION_LABELS.we_owe}</option>
                <option value="they_owe">{DIRECTION_OPTION_LABELS.they_owe}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fa-items" className="mb-1 block text-xs font-semibold text-slate-700">
              محصولات / اقلام خریداری‌شده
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
                  ? 'مثلاً: آموکسی‌سیلین ۵۰۰ میلی‌گرم (۴۰ جعبه)، ایبوپروفن ۴۰۰ میلی‌گرم (۳۰ بسته)...'
                  : 'مثلاً: ضدآفتاب SPF 50 (۲۴ عدد)، شوینده صورت (۳۶ عدد)، بالم لب...'
              }
              className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none ${
                aiFields.has('items') ? 'ai-filled' : 'border-slate-300'
              }`}
            />
          </div>

          <div>
            <label htmlFor="fa-notes" className="mb-1 block text-xs font-semibold text-slate-700">
              یادداشت (اختیاری)
            </label>
            <input
              id="fa-notes"
              type="text"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clearHighlight('notes');
              }}
              placeholder="تخفیف، مالیات، تاریخ انقضا، سررسید چک..."
              className={`w-full rounded-lg border px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none ${
                aiFields.has('notes') ? 'ai-filled' : 'border-slate-300'
              }`}
            />
          </div>

          {formError && <p className="text-sm font-medium text-red-600">{formError}</p>}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || scanning || manualBusy}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving || scanning || manualBusy}
              className={`rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {saving ? 'در حال ذخیره...' : editingFactor ? 'ذخیره تغییرات' : 'ذخیره فاکتور'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
