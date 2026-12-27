import { ChevronLeft } from 'lucide-react';
import {
  BALANCE_STATE_LABELS,
  DEPARTMENTS,
  STATUS_LABELS,
  type DepartmentId,
  type FactorBalanceState,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import type { FactorStatRow } from '../lib/analytics';
import { formatDateGregorian, formatDateJalali, formatNumber, formatToman } from '../lib/format';
import { Money } from './Money';
import { BALANCE_PILL_COLORS, STATUS_PILL_COLORS } from './charts';

const MONTH_PILL_LABELS: Record<FactorBalanceState, string> = {
  we_owe: BALANCE_STATE_LABELS.we_owe,
  they_owe: BALANCE_STATE_LABELS.they_owe,
  settled: BALANCE_STATE_LABELS.settled,
  overpaid_we_are_owed: 'طلبکاریم (اضافه‌پرداخت)',
  overpaid_we_owe: 'ما بدهکاریم (اضافه‌پرداخت)',
};

interface MonthFactorListProps {
  rows: FactorStatRow[];
  /** Show the supplier/company name next to the factor number. */
  showCompany?: boolean;
  /** Show a medicine/cosmetics tag (useful when the dashboard scope is "all"). */
  showDepartment?: boolean;
  /** When provided, each row becomes a button that opens the company page. */
  onSelectCompany?: (department: DepartmentId, companyId: string) => void;
}

/**
 * Compact list of the factors that belong to one Jalali month.
 * Used by the dashboard and the per-company analytics tab as a month drill-down.
 */
export function MonthFactorList({
  rows,
  showCompany = false,
  showDepartment = false,
  onSelectCompany,
}: MonthFactorListProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 px-3 py-5 text-center text-xs text-slate-500">
        در این ماه فاکتوری ثبت نشده است.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {rows.map((factor) => {
        const balanceState = getFactorBalanceState(factor) as FactorBalanceState;
        const interactive = Boolean(onSelectCompany);
        const inner = (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span
                    className={`text-sm font-bold text-slate-900 ${
                      interactive ? 'group-hover:text-teal-700' : ''
                    }`}
                  >
                    #{formatNumber(factor.serialNumber)}
                  </span>
                  {factor.factorNumber && (
                    <span className="text-[11px] font-medium text-slate-400">
                      {factor.factorNumber}
                    </span>
                  )}
                  {showCompany && (
                    <span className="truncate text-xs font-medium text-slate-500">
                      · {factor.companyName}
                    </span>
                  )}
                  {showDepartment && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        factor.department === 'medicine'
                          ? 'bg-teal-50 text-teal-800'
                          : 'bg-rose-50 text-rose-800'
                      }`}
                    >
                      {DEPARTMENTS[factor.department].shortName}
                    </span>
                  )}
                </div>
                <div className="shrink-0">
                  <Money
                    amount={factor.totalAmount}
                    className="text-xs font-bold text-slate-900 sm:text-sm"
                  />
                </div>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-500">
                <span>{formatDateJalali(factor.date)}</span>
                <span className="text-slate-300">·</span>
                <span>{formatDateGregorian(factor.date)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    STATUS_PILL_COLORS[factor.status]
                  }`}
                >
                  {STATUS_LABELS[factor.status]}
                </span>
                {balanceState !== 'settled' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      BALANCE_PILL_COLORS[balanceState]
                    }`}
                  >
                    {MONTH_PILL_LABELS[balanceState]}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                <span>
                  پرداخت‌شده:{' '}
                  <span className="font-semibold text-emerald-700">
                    {formatToman(factor.paidAmount)}
                  </span>
                </span>
                {factor.remainingAmount > 0.005 && (
                  <span>
                    باقیمانده:{' '}
                    <span className="font-semibold text-red-700">
                      {formatToman(factor.remainingAmount)}
                    </span>
                  </span>
                )}
                {factor.overpaidAmount > 0.005 && (
                  <span>
                    اضافه‌پرداخت:{' '}
                    <span className="font-semibold text-indigo-700">
                      {formatToman(factor.overpaidAmount)}
                    </span>
                  </span>
                )}
              </div>
            </div>
            {interactive && (
              <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
            )}
          </>
        );

        if (onSelectCompany) {
          return (
            <button
              key={factor.id}
              type="button"
              onClick={() => onSelectCompany(factor.department, factor.companyId)}
              className="group flex w-full items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-start transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              {inner}
            </button>
          );
        }

        return (
          <div
            key={factor.id}
            className="flex w-full items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
          >
            {inner}
          </div>
        );
      })}
    </div>
  );
}
