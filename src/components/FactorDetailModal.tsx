import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Image as ImageIcon,
  Package,
  Pencil,
  Pill,
  Receipt,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import {
  type Company,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatPercentWhole,
  formatToman,
} from '../lib/format';
import { getDepartmentMeta, getStatusLabel, useLang } from '../lib/i18n';
import { BalanceStatePill } from './charts';
import { ModalShell } from './ModalShell';
import { Money } from './Money';
import { SettlementsPanel } from './SettlementsPanel';

interface FactorDetailModalProps {
  factor: FactorComputed | null;
  company: Company | null;
  highlightedPaymentId?: string;
  onClose: () => void;
  onEditFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
  onOpenCompanyLedger: (factor: FactorComputed, section?: 'details' | 'settlements') => void;
  onSavePayment: (
    factor: FactorComputed,
    data: {
      id?: string;
      datePaid: string;
      amount: number;
      method: PaymentMethod;
      reference: string;
      notes: string;
    }
  ) => Promise<void>;
  onDeletePayment: (payment: Payment) => void;
}

export function FactorDetailModal({
  factor,
  company,
  highlightedPaymentId,
  onClose,
  onEditFactor,
  onViewReceipt,
  onOpenCompanyLedger,
  onSavePayment,
  onDeletePayment,
}: FactorDetailModalProps) {
  const { lang, isFa, tr } = useLang();

  if (!factor) return null;

  const isMed = factor.department === 'medicine';
  const meta = getDepartmentMeta(factor.department, lang);
  const DeptIcon = isMed ? Pill : Sparkles;
  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;
  const paidPct =
    factor.totalAmount > 0
      ? Math.min(100, Math.round((factor.paidAmount / factor.totalAmount) * 100))
      : 0;

  const statusCls =
    factor.status === 'settled'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
      : factor.status === 'partial'
        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
        : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300';

  return (
    <ModalShell
      open={Boolean(factor)}
      titleId="factor-detail-modal-title"
      title={tr(
        `جزئیات فاکتور #${formatNumber(factor.serialNumber)}`,
        `Factor #${formatNumber(factor.serialNumber)} Details`
      )}
      subtitle={
        company
          ? `${company.name} · ${meta.name}${factor.factorNumber ? ` · ${factor.factorNumber}` : ''}`
          : meta.name
      }
      maxWidthClass="max-w-3xl"
      onClose={onClose}
      icon={
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${
            isMed ? 'bg-teal-700 dark:bg-teal-600' : 'bg-rose-600'
          }`}
        >
          <Receipt className="h-5 w-5" />
        </div>
      }
    >
      <div className="max-h-[82vh] space-y-4 overflow-y-auto p-4 sm:p-5">
        {/* Top Metadata & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
                isMed
                  ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              <DeptIcon className="h-3 w-3" />
              {meta.shortName}
            </span>

            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusCls}`}>
              {getStatusLabel(factor.status, lang)}
            </span>

            <BalanceStatePill factor={factor} />

            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              {isFa
                ? `${formatDateJalali(factor.date)} · ${formatDateGregorian(factor.date)}`
                : formatDateGregorian(factor.date)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {factor.hasReceipt && (
              <button
                type="button"
                onClick={() => onViewReceipt(factor)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {tr('رسید', 'Receipt')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditFactor(factor)}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              {tr('ویرایش فاکتور', 'Edit Factor')}
            </button>
            {company && (
              <button
                type="button"
                onClick={() => onOpenCompanyLedger(factor, 'settlements')}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>{tr('صفحه شرکت', 'Supplier Ledger')}</span>
                <ForwardArrow className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Financial Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('مبلغ کل فاکتور', 'Total Amount')}
              </div>
              <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                <Money amount={factor.totalAmount} />
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('پرداخت‌شده تاکنون', 'Paid So Far')}
              </div>
              <div className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                <Money amount={factor.paidAmount} rialClassName="text-emerald-600/70 dark:text-emerald-400/75" />
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {tr('باقیمانده', 'Remaining')}
              </div>
              <div
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  factor.remainingAmount > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <Money
                  amount={factor.remainingAmount}
                  rialClassName={
                    factor.remainingAmount > 0
                      ? 'text-red-400 dark:text-red-400/80'
                      : 'text-emerald-600/70 dark:text-emerald-400/75'
                  }
                />
                {factor.overpaidAmount > 0.005 && (
                  <div className="mt-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    {tr('اضافه‌پرداخت:', 'Overpaid:')} {formatToman(factor.overpaidAmount)}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full ${isMed ? 'bg-teal-600' : 'bg-rose-600'}`}
                style={{ width: `${paidPct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{tr('پیشرفت تسویه', 'Settlement Progress')}</span>
              <span className="font-semibold tabular-nums">{formatPercentWhole(paidPct)}</span>
            </div>
          </div>
        </div>

        {/* Full Products / Items & Full Notes */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Package className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              {tr('شرح کامل محصولات و اقلام', 'Full Products & Items Description')}
            </div>
            <p className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-700 dark:text-slate-200">
              {factor.items || tr('شرحی ثبت نشده است.', 'No items description recorded.')}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <StickyNote className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              {tr('توضیحات و یادداشت فاکتور', 'Factor Notes & Memo')}
            </div>
            <p className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-700 dark:text-slate-200">
              {factor.notes || tr('یادداشتی ثبت نشده است.', 'No additional notes recorded.')}
            </p>
          </div>
        </div>

        {/* Interactive Settlement Payments */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <SettlementsPanel
            factor={factor}
            isMed={isMed}
            idPrefix="modal-"
            highlightedPaymentId={highlightedPaymentId}
            onSavePayment={onSavePayment}
            onDeletePayment={onDeletePayment}
          />
        </div>
      </div>
    </ModalShell>
  );
}
