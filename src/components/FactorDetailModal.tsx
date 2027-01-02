import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Image as ImageIcon,
  Pencil,
  Receipt,
} from 'lucide-react';
import {
  type Company,
  type DepartmentId,
  type FactorBalanceState,
  type FactorComputed,
  type FactorStatus,
  type Payment,
  type PaymentMethod,
} from '../types';
import { useCurrency } from '../lib/currency';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatPercentWhole,
} from '../lib/format';
import { getDepartmentMeta, useLang } from '../lib/i18n';
import { EditableFactorTextCards } from './EditableFactorTextCards';
import {
  CompanyTagButton,
  DepartmentTagButton,
  DuplicateBadge,
  FilterableBalancePill,
  FilterableStatusPill,
  HasNoteBadge,
} from './FactorFilterBar';
import { ModalShell } from './ModalShell';
import { Money } from './Money';
import { SettlementsPanel } from './SettlementsPanel';

interface FactorDetailModalProps {
  factor: FactorComputed | null;
  company: Company | null;
  isDuplicate?: boolean;
  highlightedPaymentId?: string;
  childModalOpen?: boolean;
  onClose: () => void;
  onEditFactor: (factor: FactorComputed) => void;
  onSaveFactorText: (
    factor: FactorComputed,
    patch: { items: string; notes: string }
  ) => Promise<void>;
  onChangeDepartment?: (factor: FactorComputed, newDept: DepartmentId) => Promise<void>;
  onViewReceipt: (factor: FactorComputed) => void;
  onOpenCompanyLedger: (factor: FactorComputed, section?: 'details' | 'settlements') => void;
  onFilterByDepartment?: (dept: DepartmentId) => void;
  onFilterByStatus?: (status: FactorStatus) => void;
  onFilterByBalanceState?: (state: FactorBalanceState) => void;
  onFilterByCompany?: (companyId: string) => void;
  onFilterHasNotes?: () => void;
  onFilterDuplicates?: () => void;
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
  isDuplicate = false,
  highlightedPaymentId,
  childModalOpen = false,
  onClose,
  onEditFactor,
  onSaveFactorText,
  onChangeDepartment,
  onViewReceipt,
  onOpenCompanyLedger,
  onFilterByDepartment,
  onFilterByStatus,
  onFilterByBalanceState,
  onFilterByCompany,
  onFilterHasNotes,
  onFilterDuplicates,
  onSavePayment,
  onDeletePayment,
}: FactorDetailModalProps) {
  const { lang, isFa, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const [editingText, setEditingText] = useState(false);
  const [movingDept, setMovingDept] = useState(false);

  useEffect(() => {
    if (!factor) setEditingText(false);
  }, [factor]);

  if (!factor) return null;

  const isMed = factor.department === 'medicine';
  const meta = getDepartmentMeta(factor.department, lang);
  const otherDept: DepartmentId = isMed ? 'cosmetics' : 'medicine';
  const hasNotes = Boolean(factor.notes.trim());
  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;
  const paidPct =
    factor.totalAmount > 0
      ? Math.min(100, Math.round((factor.paidAmount / factor.totalAmount) * 100))
      : 0;

  return (
    <ModalShell
      open={Boolean(factor)}
      titleId="factor-detail-modal-title"
      title={
        factor.factorNumber
          ? tr(`فاکتور شماره ${factor.factorNumber}`, `Invoice ${factor.factorNumber}`)
          : tr(`جزئیات فاکتور #${formatNumber(factor.serialNumber)}`, `Factor #${formatNumber(factor.serialNumber)} Details`)
      }
      subtitle={`${company ? `${company.name} · ` : ''}${meta.name} · ${tr('ترتیب ثبت:', 'Entry')} #${formatNumber(factor.serialNumber)}`}
      maxWidthClass="max-w-3xl"
      disableEscape={editingText || childModalOpen || movingDept}
      onClose={onClose}
      icon={
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl text-white ${
            hasNotes ? 'bg-red-600' : isMed ? 'bg-teal-700 dark:bg-teal-600' : 'bg-rose-600'
          }`}
        >
          <Receipt className="h-5 w-5" />
        </div>
      }
    >
      <div className="max-h-[82vh] space-y-4 overflow-y-auto p-4 sm:p-5">
        {/* Top Metadata & Quick Actions */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
            hasNotes
              ? 'border-red-300 bg-red-50/70 dark:border-red-800/80 dark:bg-red-950/30'
              : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <DepartmentTagButton
              department={factor.department}
              onClick={onFilterByDepartment}
            />

            {onChangeDepartment && (
              <button
                type="button"
                disabled={movingDept}
                onClick={async () => {
                  setMovingDept(true);
                  try {
                    await onChangeDepartment(factor, otherDept);
                  } finally {
                    setMovingDept(false);
                  }
                }}
                title={tr(
                  `انتقال این فاکتور به بخش ${getDepartmentMeta(otherDept, lang).shortName}`,
                  `Move this factor to ${getDepartmentMeta(otherDept, lang).shortName}`
                )}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-teal-400"
              >
                {tr(
                  `⇄ انتقال به ${getDepartmentMeta(otherDept, lang).shortName}`,
                  `⇄ Move to ${getDepartmentMeta(otherDept, lang).shortName}`
                )}
              </button>
            )}

            {company && (
              <CompanyTagButton
                companyId={company.id}
                companyName={company.name}
                department={factor.department}
                onClick={onFilterByCompany}
              />
            )}

            <FilterableStatusPill status={factor.status} onClick={onFilterByStatus} />

            <FilterableBalancePill factor={factor} onClick={onFilterByBalanceState} />

            {hasNotes && (
              <HasNoteBadge notePreview={factor.notes} onClick={onFilterHasNotes} />
            )}

            {isDuplicate && <DuplicateBadge onClick={onFilterDuplicates} />}

            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              {`${formatDateJalali(factor.date)} · ${formatDateGregorian(factor.date)}`}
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
                    {tr('اضافه‌پرداخت:', 'Overpaid:')} {formatPrimary(factor.overpaidAmount)}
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

        {/* Inline-Editable Full Products / Items & Factor Notes */}
        <EditableFactorTextCards
          factor={factor}
          variant="modal"
          idPrefix="detail-modal-"
          onSaveFactorText={onSaveFactorText}
          onEditingChange={setEditingText}
        />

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
