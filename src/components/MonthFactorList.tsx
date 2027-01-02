import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Package, Pencil, Wallet } from 'lucide-react';
import {
  type DepartmentId,
  type FactorBalanceState,
  type FactorSortMode,
  type FactorStatus,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { useCurrency } from '../lib/currency';
import { sortFactorRows, type FactorStatRow } from '../lib/analytics';
import { formatDateGregorian, formatDateJalali, formatNumber } from '../lib/format';
import { useLang } from '../lib/i18n';
import { Money } from './Money';
import { FactorSortControl } from './charts';
import {
  CompanyTagButton,
  DepartmentTagButton,
  FilterableBalancePill,
  FilterableStatusPill,
  HasNoteBadge,
  NOTED_CARD_CLASS,
} from './FactorFilterBar';

interface MonthFactorListProps {
  rows: FactorStatRow[];
  /** Show the supplier/company name next to the factor number. */
  showCompany?: boolean;
  /** Show a medicine/cosmetics tag (useful when the dashboard scope is "all"). */
  showDepartment?: boolean;
  /** Show inline sort controls above the factor list. */
  showSort?: boolean;
  /** Optional controlled sort mode so parent views can preserve selection across navigation. */
  sortMode?: FactorSortMode;
  onSortModeChange?: (mode: FactorSortMode) => void;
  /** Called when clicking a factor card to inspect full details/products/settlements. */
  onSelectFactor?: (factorId: string) => void;
  /** Called when clicking the factor Edit button to edit fields & descriptions directly in place. */
  onEditFactor?: (factorId: string) => void;
  /** Called when clicking a factor's settlements pill directly. */
  onSelectSettlements?: (factorId: string) => void;
  /** Optional interactive filter callbacks for status, direction, and company tags. */
  activeStatus?: FactorStatus | 'all';
  activeBalanceState?: FactorBalanceState | 'all';
  activeCompanyId?: string | 'all';
  onClickStatus?: (status: FactorStatus) => void;
  onClickBalanceState?: (state: FactorBalanceState) => void;
  onClickCompany?: (companyId: string) => void;
  onClickDepartment?: (dept: DepartmentId) => void;
}

/**
 * Interactive list of factors belonging to the active analytics period or selected bars.
 * Used by both Storewide Analytics and Per-Company Analytics drill-downs.
 */
export function MonthFactorList({
  rows,
  showCompany = false,
  showDepartment = false,
  showSort = true,
  sortMode,
  onSortModeChange,
  onSelectFactor,
  onEditFactor,
  onSelectSettlements,
  activeStatus = 'all',
  activeBalanceState = 'all',
  activeCompanyId = 'all',
  onClickStatus,
  onClickBalanceState,
  onClickCompany,
  onClickDepartment,
}: MonthFactorListProps) {
  const { isFa, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const [localSortMode, setLocalSortMode] = useState<FactorSortMode>('factor_num_desc');
  const activeSortMode = sortMode ?? localSortMode;
  const setActiveSortMode = onSortModeChange ?? setLocalSortMode;
  const sortedRows = useMemo(() => sortFactorRows(rows, activeSortMode), [rows, activeSortMode]);

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 px-3 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
        {tr('در این بازه فاکتوری ثبت نشده است.', 'No factors recorded in this period.')}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {showSort && rows.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {tr(`${formatNumber(rows.length)} فاکتور`, `${rows.length} factors`)}
          </span>
          <FactorSortControl value={activeSortMode} onChange={setActiveSortMode} />
        </div>
      )}

      <div className="space-y-1.5">
        {sortedRows.map((factor) => {
          const balanceState = getFactorBalanceState(factor) as FactorBalanceState;
          const interactive = Boolean(onSelectFactor);
          const hasNotes = Boolean(factor.notes.trim());

          return (
            <div
              key={factor.id}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              onClick={interactive ? () => onSelectFactor?.(factor.id) : undefined}
              onKeyDown={
                interactive
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectFactor?.(factor.id);
                      }
                    }
                  : undefined
              }
              className={`group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-start transition-colors ${
                hasNotes
                  ? NOTED_CARD_CLASS
                  : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
              } ${
                interactive
                  ? 'cursor-pointer hover:border-teal-300 hover:bg-slate-50 dark:hover:border-teal-700 dark:hover:bg-slate-800/70'
                  : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span
                      className={`text-sm font-extrabold text-slate-900 tabular-nums dark:text-slate-50 ${
                        interactive ? 'group-hover:text-teal-700 dark:group-hover:text-teal-400' : ''
                      }`}
                    >
                      {factor.factorNumber || `#${formatNumber(factor.serialNumber)}`}
                    </span>
                    <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                      #{formatNumber(factor.serialNumber)}
                    </span>
                    {showCompany && (
                      <CompanyTagButton
                        companyId={factor.companyId}
                        companyName={factor.companyName}
                        department={factor.department}
                        active={activeCompanyId === factor.companyId}
                        onClick={onClickCompany}
                      />
                    )}
                    {showDepartment && (
                      <DepartmentTagButton
                        department={factor.department}
                        onClick={onClickDepartment}
                      />
                    )}
                  </div>
                  <div className="shrink-0">
                    <Money
                      amount={factor.totalAmount}
                      className="text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm"
                    />
                  </div>
                </div>

                {factor.items && (
                  <p className="mt-1 line-clamp-1 flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <Package className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
                    <span className="truncate">{factor.items}</span>
                  </p>
                )}
                {hasNotes && (
                  <p className="mt-0.5 line-clamp-1 flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-300">
                    <HasNoteBadge notePreview={factor.notes} />
                    <span className="truncate">{factor.notes}</span>
                  </p>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>{formatDateJalali(factor.date)}</span>
                  <span className="text-slate-400 dark:text-slate-600">·</span>
                  <span>{formatDateGregorian(factor.date)}</span>
                  <FilterableStatusPill
                    status={factor.status}
                    active={activeStatus === factor.status}
                    onClick={onClickStatus}
                    className="text-[10px]"
                  />
                  <FilterableBalancePill
                    factor={factor}
                    active={activeBalanceState === balanceState}
                    onClick={onClickBalanceState}
                    className="rounded-full text-[10px]"
                  />
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span>
                      {tr('پرداخت‌شده:', 'Paid:')}{' '}
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatPrimary(factor.paidAmount)}
                      </span>
                    </span>
                    {factor.remainingAmount > 0.005 && (
                      <span>
                        {tr('باقیمانده:', 'Remaining:')}{' '}
                        <span className="font-semibold text-red-700 dark:text-red-400">
                          {formatPrimary(factor.remainingAmount)}
                        </span>
                      </span>
                    )}
                    {factor.overpaidAmount > 0.005 && (
                      <span>
                        {tr('اضافه‌پرداخت:', 'Overpaid:')}{' '}
                        <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                          {formatPrimary(factor.overpaidAmount)}
                        </span>
                      </span>
                    )}
                  </div>

                  {(onEditFactor || onSelectSettlements) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onEditFactor && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditFactor(factor.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                          title={tr('ویرایش فاکتور', 'Edit factor')}
                        >
                          <Pencil className="h-2.5 w-2.5" />
                          {tr('ویرایش', 'Edit')}
                        </button>
                      )}
                      {onSelectSettlements && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSettlements(factor.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                        >
                          <Wallet className="h-2.5 w-2.5" />
                          {tr(
                            `تسویه‌ها (${formatNumber(factor.paymentCount)})`,
                            `Settlements (${factor.paymentCount})`
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {interactive &&
                (isFa ? (
                  <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-teal-600 dark:text-slate-500 dark:group-hover:text-teal-400" />
                ) : (
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-teal-600 dark:text-slate-500 dark:group-hover:text-teal-400" />
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
