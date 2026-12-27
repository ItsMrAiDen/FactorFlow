import { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import type { FactorComputed, ReceiptImage } from '../types';
import { storage } from '../lib/storage';
import { formatBytes, formatDateShort, formatNumber } from '../lib/format';
import { useLang } from '../lib/i18n';

interface ReceiptPreviewModalProps {
  factor: FactorComputed | null;
  onClose: () => void;
}

export function ReceiptPreviewModal({ factor, onClose }: ReceiptPreviewModalProps) {
  const { tr } = useLang();
  const [receipt, setReceipt] = useState<ReceiptImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!factor) {
      setReceipt(null);
      setError('');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setReceipt(null);
    storage
      .getReceipt(factor.id)
      .then((res) => {
        if (cancelled) return;
        if (res) setReceipt(res);
        else setError(tr('عکس رسید در حافظه پیدا نشد.', 'Receipt photo not found in storage.'));
      })
      .catch(() => {
        if (!cancelled) {
          setError(tr('بارگذاری عکس رسید ممکن نشد.', 'Could not load receipt photo.'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [factor]);

  useEffect(() => {
    if (!factor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [factor, onClose]);

  if (!factor) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tr('پیش‌نمایش رسید', 'Receipt Preview')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {tr('رسید — فاکتور شماره', 'Receipt — Factor #')} {formatNumber(factor.serialNumber)}
              {factor.factorNumber ? ` (${factor.factorNumber})` : ''}
            </h2>
            <p className="text-xs text-slate-600">
              {formatDateShort(factor.date)}
              {receipt ? ` · ${formatBytes(receipt.sizeBytes)} (${receipt.width}×${receipt.height})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {receipt && (
              <a
                href={receipt.dataUrl}
                download={`factor-${factor.serialNumber}${
                  factor.factorNumber ? `-${factor.factorNumber}` : ''
                }.jpg`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                {tr('ذخیره', 'Download')}
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
              aria-label={tr('بستن', 'Close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
              {tr('در حال بارگذاری عکس رسید...', 'Loading receipt photo...')}
            </div>
          )}
          {!loading && error && <p className="text-sm text-red-600">{error}</p>}
          {!loading && receipt && (
            <img
              src={receipt.dataUrl}
              alt={`${tr('رسید فاکتور شماره', 'Receipt for factor #')} ${factor.serialNumber}`}
              className="max-h-[70vh] w-auto rounded border border-slate-300 bg-white object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
