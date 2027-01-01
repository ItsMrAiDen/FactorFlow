import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Building2,
  Image as ImageIcon,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react';
import type {
  DepartmentId,
  FactorBalanceState,
  FactorComputed,
  FactorSortMode,
  FactorStatus,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import {
  clearFactorFilters,
  getFactorSortOptions,
  hasActiveFactorFilters,
  toggleBalanceFilter,
  toggleCompanyFilter,
  toggleStatusFilter,
  type FactorFilterCounts,
  type FactorFilterState,
} from '../lib/factorFilters';
import { formatNumber, formatToman, roundCurrency } from '../lib/format';
import { getBalanceStateLabel, getStatusLabel, useLang } from '../lib/i18n';
import { BALANCE_PILL_COLORS } from './charts';

const STATUS_ACTIVE_STYLES: Record<FactorStatus, string> = {
  unpaid: 'ring-2 ring-red-500/70 ring-offset-1 dark:ring-red-400/80 dark:ring-offset-slate-900',
  partial: 'ring-2 ring-amber-500/70 ring-offset-1 dark:ring-amber-400/80 dark:ring-offset-slate-900',
  settled: 'ring-2 ring-emerald-500/70 ring-offset-1 dark:ring-emerald-400/80 dark:ring-offset-slate-900',
};

const STATUS_BADGE_STYLES: Record<FactorStatus, string> = {
  settled:
    'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/70',
  partial:
    'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/70',
  unpaid:
    'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/70',
};

const BALANCE_ACTIVE_STYLES: Record<FactorBalanceState, string> = {
  we_owe: 'ring-2 ring-slate-500/60 ring-offset-1 dark:ring-slate-400/70 dark:ring-offset-slate-900',
  they_owe: 'ring-2 ring-indigo-500/70 ring-offset-1 dark:ring-indigo-400/80 dark:ring-offset-slate-900',
  settled: 'ring-2 ring-emerald-500/70 ring-offset-1 dark:ring-emerald-400/80 dark:ring-offset-slate-900',
  overpaid_we_are_owed:
    'ring-2 ring-indigo-500/70 ring-offset-1 dark:ring-indigo-400/80 dark:ring-offset-slate-900',
  overpaid_we_owe:
    'ring-2 ring-rose-500/70 ring-offset-1 dark:ring-rose-400/80 dark:ring-offset-slate-900',
};

interface FilterableStatusPillProps {
  status: FactorStatus;
  active?: boolean;
  onClick?: (status: FactorStatus) => void;
  className?: string;
}

export function FilterableStatusPill({
  status,
  active = false,
  onClick,
  className = '',
}: FilterableStatusPillProps) {
  const { lang, tr } = useLang();
  const label = getStatusLabel(status, lang);
  const baseCls = `inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${STATUS_BADGE_STYLES[status]} ${
    active ? STATUS_ACTIVE_STYLES[status] : ''
  } ${className}`;

  if (!onClick) {
    return <span className={baseCls}>{label}</span>;
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={
        active
          ? tr(`حذف فیلتر وضعیت «${label}»`, `Clear "${label}" status filter`)
          : tr(`نمایش فقط فاکتورهای «${label}»`, `Show only "${label}" factors`)
      }
      onClick={(e) => {
        e.stopPropagation();
        onClick(status);
      }}
      className={`${baseCls} cursor-pointer`}
    >
      {label}
    </button>
  );
}

interface FilterableBalancePillProps {
  factor: Pick<FactorComputed, 'direction' | 'overpaidAmount' | 'remainingAmount' | 'status'>;
  active?: boolean;
  onClick?: (state: FactorBalanceState) => void;
  className?: string;
}

export function FilterableBalancePill({
  factor,
  active = false,
  onClick,
  className = '',
}: FilterableBalancePillProps) {
  const { lang, tr } = useLang();
  const state = getFactorBalanceState(factor);
  const label = getBalanceStateLabel(state, lang);
  const baseCls = `inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-all ${
    BALANCE_PILL_COLORS[state]
  } ${active ? BALANCE_ACTIVE_STYLES[state] : ''} ${className}`;

  if (!onClick) {
    return <span className={baseCls}>{label}</span>;
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={
        active
          ? tr(`حذف فیلتر جهت «${label}»`, `Clear "${label}" direction filter`)
          : tr(`نمایش فقط فاکتورهای «${label}»`, `Show only "${label}" factors`)
      }
      onClick={(e) => {
        e.stopPropagation();
        onClick(state);
      }}
      className={`${baseCls} cursor-pointer hover:brightness-95 dark:hover:brightness-110`}
    >
      {label}
    </button>
  );
}

interface CompanyTagButtonProps {
  companyId: string;
  companyName: string;
  department?: DepartmentId;
  active?: boolean;
  onClick?: (companyId: string) => void;
  className?: string;
}

export function CompanyTagButton({
  companyId,
  companyName,
  department,
  active = false,
  onClick,
  className = '',
}: CompanyTagButtonProps) {
  const { tr } = useLang();
  const isMed = department === 'medicine';
  const isCos = department === 'cosmetics';

  const colorCls = active
    ? isMed
      ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
      : isCos
        ? 'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600'
        : 'border-slate-800 bg-slate-800 text-white dark:border-teal-500 dark:bg-teal-600'
    : isMed
      ? 'border-teal-200/90 bg-teal-50/70 text-teal-900 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/60'
      : isCos
        ? 'border-rose-200/90 bg-rose-50/70 text-rose-900 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60'
        : 'border-slate-200 bg-slate-100/80 text-slate-700 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

  const baseCls = `inline-flex max-w-[180px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${colorCls} ${className}`;

  if (!onClick) {
    return (
      <span className={baseCls}>
        <Building2 className="h-3 w-3 shrink-0 opacity-75" />
        <span className="truncate">{companyName}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={
        active
          ? tr(`حذف فیلتر شرکت «${companyName}»`, `Clear "${companyName}" filter`)
          : tr(`نمایش همه فاکتورهای «${companyName}»`, `Filter all factors for "${companyName}"`)
      }
      onClick={(e) => {
        e.stopPropagation();
        onClick(companyId);
      }}
      className={`${baseCls} cursor-pointer`}
    >
      <Building2 className="h-3 w-3 shrink-0 opacity-80" />
      <span className="truncate">{companyName}</span>
    </button>
  );
}

interface FactorSortSelectProps {
  value: FactorSortMode;
  onChange: (mode: FactorSortMode) => void;
  includeCompany?: boolean;
  id?: string;
}

export function FactorSortSelect({
  value,
  onChange,
  includeCompany = false,
  id,
}: FactorSortSelectProps) {
  const { lang, tr } = useLang();
  const options = getFactorSortOptions(lang, includeCompany);

  return (
    <div className="flex items-center gap-1.5">
      <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
      <select
        id={id}
        aria-label={tr('مرتب‌سازی فاکتورها', 'Sort factors')}
        value={value}
        onChange={(e) => onChange(e.target.value as FactorSortMode)}
        className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-teal-500"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface FactorFilterBarProps {
  state: FactorFilterState;
  counts: FactorFilterCounts;
  filteredCount: number;
  totalCount: number;
  /** Optional summary totals for the currently matching factors. */
  filteredTotals?: {
    totalBilled: number;
    totalPaid: number;
    totalRemaining: number;
  };
  selectedCompanyName?: string;
  department?: DepartmentId;
  compact?: boolean;
  onChange: (next: FactorFilterState) => void;
  onOpenCompany?: (companyId: string) => void;
}

export function FactorFilterBar({
  state,
  counts,
  filteredCount,
  totalCount,
  filteredTotals,
  selectedCompanyName,
  department,
  compact = false,
  onChange,
  onOpenCompany,
}: FactorFilterBarProps) {
  const { lang, isFa, tr } = useLang();
  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;
  const activeFilters = hasActiveFactorFilters(state);

  const chipCls = (active: boolean, activeClasses: string) =>
    `inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
      active
        ? activeClasses
        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  const statusItems: Array<{ id: FactorStatus; count: number; activeCls: string }> = [
    {
      id: 'unpaid',
      count: counts.unpaid,
      activeCls:
        'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600',
    },
    {
      id: 'partial',
      count: counts.partial,
      activeCls:
        'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-600',
    },
    {
      id: 'settled',
      count: counts.settled,
      activeCls:
        'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600',
    },
  ];

  const directionItems: Array<{ id: FactorBalanceState; count: number; activeCls: string }> = [
    {
      id: 'we_owe',
      count: counts.we_owe,
      activeCls:
        'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900',
    },
    {
      id: 'they_owe',
      count: counts.they_owe,
      activeCls:
        'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-600',
    },
    {
      id: 'settled',
      count: counts.balance_settled,
      activeCls:
        'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600',
    },
  ];

  if (counts.overpaid_we_are_owed > 0 || state.balanceState === 'overpaid_we_are_owed') {
    directionItems.push({
      id: 'overpaid_we_are_owed',
      count: counts.overpaid_we_are_owed,
      activeCls:
        'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-600',
    });
  }
  if (counts.overpaid_we_owe > 0 || state.balanceState === 'overpaid_we_owe') {
    directionItems.push({
      id: 'overpaid_we_owe',
      count: counts.overpaid_we_owe,
      activeCls:
        'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600',
    });
  }

  const showReceiptChip = !compact && (counts.hasReceipt > 0 || state.receiptOnly);
  const showNoPaymentsChip = !compact && (counts.noPayments > 0 || state.noPaymentsOnly);
  const showOverpaidChip = counts.overpaid > 0 || state.overpaidOnly;

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${
        compact ? 'space-y-2 p-2.5' : 'space-y-2.5 p-3'
      }`}
    >
      {/* Status Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {tr('وضعیت:', 'Status:')}
        </span>
        <button
          type="button"
          aria-pressed={state.status === 'all'}
          onClick={() => onChange({ ...state, status: 'all' })}
          className={chipCls(
            state.status === 'all',
            'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
          )}
        >
          <span>{tr('همه', 'All')}</span>
          <span className="opacity-75 tabular-nums">({formatNumber(counts.all)})</span>
        </button>
        {statusItems.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={state.status === item.id}
            onClick={() =>
              onChange({ ...state, status: toggleStatusFilter(state.status, item.id) })
            }
            className={chipCls(state.status === item.id, item.activeCls)}
          >
            <span>{getStatusLabel(item.id, lang)}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(item.count)})</span>
          </button>
        ))}

        {/* Quick attribute filters */}
        {(showReceiptChip || showNoPaymentsChip || showOverpaidChip) && (
          <div className="ms-0 flex flex-wrap items-center gap-1.5 sm:ms-auto">
            {showReceiptChip && (
              <button
                type="button"
                aria-pressed={state.receiptOnly}
                onClick={() => onChange({ ...state, receiptOnly: !state.receiptOnly })}
                className={chipCls(
                  state.receiptOnly,
                  'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                )}
              >
                <ImageIcon className="h-3 w-3" />
                <span>{tr('دارای رسید', 'Has Receipt')}</span>
                <span className="opacity-75 tabular-nums">({formatNumber(counts.hasReceipt)})</span>
              </button>
            )}
            {showNoPaymentsChip && (
              <button
                type="button"
                aria-pressed={state.noPaymentsOnly}
                onClick={() => onChange({ ...state, noPaymentsOnly: !state.noPaymentsOnly })}
                className={chipCls(
                  state.noPaymentsOnly,
                  'border-slate-700 bg-slate-700 text-white dark:border-slate-300 dark:bg-slate-200 dark:text-slate-900'
                )}
              >
                <span>{tr('بدون پرداخت', 'No Payments')}</span>
                <span className="opacity-75 tabular-nums">({formatNumber(counts.noPayments)})</span>
              </button>
            )}
            {showOverpaidChip && (
              <button
                type="button"
                aria-pressed={state.overpaidOnly}
                onClick={() => onChange({ ...state, overpaidOnly: !state.overpaidOnly })}
                className={chipCls(
                  state.overpaidOnly,
                  'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-600'
                )}
              >
                <span>{tr('اضافه‌پرداخت', 'Overpaid')}</span>
                <span className="opacity-75 tabular-nums">({formatNumber(counts.overpaid)})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Direction / Balance-State Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {tr('جهت:', 'Direction:')}
        </span>
        <button
          type="button"
          aria-pressed={state.balanceState === 'all'}
          onClick={() => onChange({ ...state, balanceState: 'all' })}
          className={chipCls(
            state.balanceState === 'all',
            'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
          )}
        >
          <span>{tr('همه', 'All')}</span>
        </button>
        {directionItems.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={state.balanceState === item.id}
            onClick={() =>
              onChange({
                ...state,
                balanceState: toggleBalanceFilter(state.balanceState, item.id),
              })
            }
            className={chipCls(state.balanceState === item.id, item.activeCls)}
          >
            <span>{getBalanceStateLabel(item.id, lang)}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(item.count)})</span>
          </button>
        ))}

        {/* Active Company Tag */}
        {state.companyId !== 'all' && selectedCompanyName && (
          <div className="ms-0 inline-flex flex-wrap items-center gap-1.5 sm:ms-auto">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <Tag className="h-3 w-3" />
              {tr('شرکت:', 'Company:')}
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({ ...state, companyId: toggleCompanyFilter(state.companyId, state.companyId) })
              }
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 ${
                department === 'cosmetics'
                  ? 'border-rose-600 bg-rose-600'
                  : 'border-teal-700 bg-teal-700 dark:border-teal-500 dark:bg-teal-600'
              }`}
              title={tr('حذف فیلتر شرکت', 'Clear company filter')}
            >
              <span>{selectedCompanyName}</span>
              <X className="h-3 w-3" />
            </button>
            {onOpenCompany && (
              <button
                type="button"
                onClick={() => onOpenCompany(state.companyId)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span>{tr('صفحه شرکت', 'Open Company')}</span>
                <ForwardArrow className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Summary & Clear */}
      {(activeFilters || filteredTotals) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {tr(
                `نمایش ${formatNumber(filteredCount)} از ${formatNumber(totalCount)} فاکتور`,
                `Showing ${formatNumber(filteredCount)} of ${formatNumber(totalCount)} factors`
              )}
            </span>
            {filteredTotals && (
              <>
                <span className="inline-flex items-center gap-1">
                  {tr('مجموع:', 'Total:')}
                  <span className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatToman(roundCurrency(filteredTotals.totalBilled))}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  {tr('پرداختی:', 'Paid:')}
                  <span className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatToman(roundCurrency(filteredTotals.totalPaid))}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  {tr('باقیمانده:', 'Remaining:')}
                  <span
                    className={`font-bold tabular-nums ${
                      filteredTotals.totalRemaining > 0.005
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatToman(roundCurrency(filteredTotals.totalRemaining))}
                  </span>
                </span>
              </>
            )}
          </div>

          {activeFilters && (
            <button
              type="button"
              onClick={() => onChange(clearFactorFilters(state))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{tr('پاک‌کردن فیلترها', 'Clear Filters')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
