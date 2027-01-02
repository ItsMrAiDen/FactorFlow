import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarRange,
  Check,
  ChevronDown,
  Image as ImageIcon,
  Pill,
  RotateCcw,
  Sparkles,
  StickyNote,
  Tag,
  X,
} from 'lucide-react';
import type {
  DepartmentId,
  FactorBalanceState,
  FactorComputed,
  FactorSortMode,
  FactorStatus,
  PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { useCompanyColor } from '../lib/companyColors';
import { useCurrency } from '../lib/currency';
import {
  clearFactorFilters,
  getColumnSortDirection,
  getFactorSortOptions,
  hasActiveFactorFilters,
  nextSortModeForColumn,
  toggleBalanceFilter,
  toggleCompanyFilter,
  toggleDepartmentFilter,
  togglePaymentMethodFilter,
  toggleStatusFilter,
  type FactorFilterCounts,
  type FactorFilterState,
  type SortColumn,
} from '../lib/factorFilters';
import { formatNumber, roundCurrency } from '../lib/format';
import {
  getBalanceStateLabel,
  getDepartmentMeta,
  getPaymentMethodLabel,
  getStatusLabel,
  useLang,
} from '../lib/i18n';
import { BALANCE_PILL_COLORS } from './charts';
import { JalaliDateInput } from './JalaliDateInput';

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

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank Transfer', 'Card', 'Check', 'Other'];

/** Red styling applied to factor rows/cards that carry Factor Notes & Memo. */
export const NOTED_ROW_CLASS =
  'bg-red-50/75 hover:bg-red-50 border-s-4 border-s-red-500 dark:bg-red-950/30 dark:hover:bg-red-950/45 dark:border-s-red-500';
export const NOTED_CARD_CLASS =
  'border-red-300 bg-red-50/70 dark:border-red-800/80 dark:bg-red-950/30';

interface DepartmentTagButtonProps {
  department: DepartmentId;
  active?: boolean;
  onClick?: (dept: DepartmentId) => void;
  className?: string;
}

export function DepartmentTagButton({
  department,
  active = false,
  onClick,
  className = '',
}: DepartmentTagButtonProps) {
  const { lang, tr } = useLang();
  const meta = getDepartmentMeta(department, lang);
  const Icon = department === 'medicine' ? Pill : Sparkles;

  const baseCls =
    department === 'medicine'
      ? active
        ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
        : 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/70'
      : active
        ? 'border-rose-700 bg-rose-700 text-white dark:border-rose-500 dark:bg-rose-600'
        : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/70';

  const cls = `inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors ${baseCls} ${className}`;

  if (!onClick) {
    return (
      <span className={cls}>
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{meta.shortName}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={
        active
          ? tr(`حذف فیلتر بخش «${meta.shortName}»`, `Clear "${meta.shortName}" filter`)
          : tr(`نمایش فقط فاکتورهای «${meta.shortName}»`, `Show only "${meta.shortName}" factors`)
      }
      onClick={(e) => {
        e.stopPropagation();
        onClick(department);
      }}
      className={`${cls} cursor-pointer`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{meta.shortName}</span>
    </button>
  );
}

export function HasNoteBadge({
  active = false,
  onClick,
  notePreview,
}: {
  active?: boolean;
  onClick?: () => void;
  notePreview?: string;
}) {
  const { tr } = useLang();
  const cls = `inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors ${
    active
      ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600'
      : 'border-red-300 bg-red-100/90 text-red-800 hover:bg-red-200 dark:border-red-800 dark:bg-red-950/70 dark:text-red-300 dark:hover:bg-red-900/70'
  }`;

  const titleText = notePreview
    ? `${tr('یادداشت:', 'Note:')} ${notePreview.slice(0, 120)}`
    : tr('فیلتر فاکتورهای دارای یادداشت', 'Filter factors with notes');

  if (!onClick) {
    return (
      <span className={cls} title={titleText}>
        <StickyNote className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span>{tr('یادداشت‌دار', 'Note')}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={titleText}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`${cls} cursor-pointer`}
    >
      <StickyNote className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>{tr('یادداشت‌دار', 'Note')}</span>
    </button>
  );
}

export function DuplicateBadge({
  active = false,
  onClick,
}: {
  active?: boolean;
  onClick?: () => void;
}) {
  const { tr } = useLang();
  const cls = `inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors ${
    active
      ? 'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-600'
      : 'border-amber-300 bg-amber-100/90 text-amber-900 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300 dark:hover:bg-amber-900/70'
  }`;

  if (!onClick) {
    return (
      <span className={cls} title={tr('شماره فاکتور یا مبلغ/تاریخ تکراری یا مشابه', 'Possible duplicate factor')}>
        <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span>{tr('مشابه/تکراری', 'Duplicate?')}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      title={tr('نمایش همه فاکتورهای مشابه یا تکراری', 'Filter possible duplicate factors')}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`${cls} cursor-pointer`}
    >
      <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>{tr('مشابه/تکراری', 'Duplicate?')}</span>
    </button>
  );
}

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
  const baseCls = `inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${STATUS_BADGE_STYLES[status]} ${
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
  const baseCls = `inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-all ${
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
  const color = useCompanyColor(companyId, department);

  const baseCls = `inline-flex max-w-[160px] items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
    active ? color.pillActive : color.pill
  } ${className}`;

  if (!onClick) {
    return (
      <span className={baseCls}>
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-white' : color.dot}`}
          aria-hidden="true"
        />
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
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-white' : color.dot}`}
        aria-hidden="true"
      />
      <span className="truncate">{companyName}</span>
    </button>
  );
}

/**
 * Clickable table header cell that cycles asc/desc sorting on the matching column.
 */
export function SortableTh({
  column,
  sortMode,
  onSort,
  className = '',
  children,
}: {
  column: SortColumn;
  sortMode: FactorSortMode;
  onSort: (next: FactorSortMode) => void;
  className?: string;
  children: ReactNode;
}) {
  const { tr } = useLang();
  const activeDir = getColumnSortDirection(sortMode, column);

  return (
    <th
      aria-sort={activeDir === 'asc' ? 'ascending' : activeDir === 'desc' ? 'descending' : 'none'}
      className={`px-2 py-2.5 select-none whitespace-nowrap ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(nextSortModeForColumn(sortMode, column))}
        title={tr('کلیک برای مرتب‌سازی بر اساس این ستون', 'Click to sort by this column')}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-bold transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700/70 dark:hover:text-slate-100 ${
          activeDir ? 'text-teal-800 dark:text-teal-300' : 'text-slate-600 dark:text-slate-300'
        }`}
      >
        <span>{children}</span>
        {activeDir === 'asc' ? (
          <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : activeDir === 'desc' ? (
          <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <ArrowDownUp className="h-3 w-3 shrink-0 opacity-40" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

const FLIP_SORT_PAIRS: Partial<Record<FactorSortMode, FactorSortMode>> = {
  factor_num_desc: 'factor_num_asc',
  factor_num_asc: 'factor_num_desc',
  date_desc: 'date_asc',
  date_asc: 'date_desc',
  amount_desc: 'amount_asc',
  amount_asc: 'amount_desc',
  remaining_desc: 'remaining_asc',
  remaining_asc: 'remaining_desc',
  paid_desc: 'paid_asc',
  paid_asc: 'paid_desc',
  serial_desc: 'serial_asc',
  serial_asc: 'serial_desc',
  company_asc: 'company_desc',
  company_desc: 'company_asc',
};

interface FactorSortSelectProps {
  value: FactorSortMode;
  onChange: (mode: FactorSortMode) => void;
  includeCompany?: boolean;
  id?: string;
}

/**
 * Custom accessible vertical sort menu popover (replaces native select) so all
 * directional sort options are listed clearly top-to-bottom with an instant flip button.
 */
export function FactorSortSelect({
  value,
  onChange,
  includeCompany = false,
  id,
}: FactorSortSelectProps) {
  const { lang, tr } = useLang();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const options = getFactorSortOptions(lang, includeCompany);
  const activeOption = options.find((o) => o.value === value) ?? options[0];
  const flipped = FLIP_SORT_PAIRS[value];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1">
      {flipped && (
        <button
          type="button"
          onClick={() => onChange(flipped)}
          title={tr('معکوس کردن جهت مرتب‌سازی', 'Reverse sort direction')}
          aria-label={tr('معکوس کردن جهت مرتب‌سازی', 'Reverse sort direction')}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-400"
        >
          <ArrowDownUp className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={tr('مرتب‌سازی فاکتورها', 'Sort factors')}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-500 hover:bg-slate-50 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-slate-800"
      >
        <span className="truncate max-w-[165px] sm:max-w-[210px]">{activeOption?.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={tr('گزینه‌های مرتب‌سازی', 'Sort options')}
          className="absolute end-0 top-full z-30 mt-1.5 flex max-h-80 w-60 flex-col overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {options.map((opt) => {
            const isActive = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span>{opt.label}</span>
                {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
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
  /** Shows Medicine / Cosmetics department filter chips (for global All Factors tab). */
  showDepartmentFilter?: boolean;
  /** Shows payment method filter chips and Jalali date range controls. */
  showAdvancedFilters?: boolean;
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
  showDepartmentFilter = false,
  showAdvancedFilters = false,
  compact = false,
  onChange,
  onOpenCompany,
}: FactorFilterBarProps) {
  const { lang, isFa, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;
  const activeFilters = hasActiveFactorFilters(state);
  const selectedCompanyColor = useCompanyColor(state.companyId, department);
  const hasDateRange = Boolean(state.dateFrom || state.dateTo);
  const [dateOpen, setDateOpen] = useState(hasDateRange);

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
      activeCls: 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600',
    },
    {
      id: 'partial',
      count: counts.partial,
      activeCls: 'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-600',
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
      activeCls: 'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600',
    });
  }

  const showReceiptChip = !compact && (counts.hasReceipt > 0 || state.receiptOnly);
  const showNoPaymentsChip = !compact && (counts.noPayments > 0 || state.noPaymentsOnly);
  const showOverpaidChip = counts.overpaid > 0 || state.overpaidOnly;
  const showHasNotesChip = counts.hasNotes > 0 || state.hasNotesOnly;
  const showDuplicatesChip = counts.duplicates > 0 || state.duplicatesOnly;
  const availableMethods = PAYMENT_METHODS.filter(
    (m) => counts.methods[m] > 0 || state.paymentMethod === m
  );

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${
        compact ? 'space-y-2 p-2.5' : 'space-y-2.5 p-3'
      }`}
    >
      {/* Department Row (Global All Factors tab) */}
      {showDepartmentFilter && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {tr('بخش:', 'Department:')}
          </span>
          <button
            type="button"
            aria-pressed={state.department === 'all'}
            onClick={() => onChange({ ...state, department: 'all' })}
            className={chipCls(
              state.department === 'all',
              'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
            )}
          >
            <span>{tr('همه بخش‌ها', 'All Departments')}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(counts.all)})</span>
          </button>
          <button
            type="button"
            aria-pressed={state.department === 'medicine'}
            onClick={() =>
              onChange({
                ...state,
                department: toggleDepartmentFilter(state.department, 'medicine'),
              })
            }
            className={chipCls(
              state.department === 'medicine',
              'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
            )}
          >
            <Pill className="h-3 w-3" />
            <span>{getDepartmentMeta('medicine', lang).shortName}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(counts.medicine)})</span>
          </button>
          <button
            type="button"
            aria-pressed={state.department === 'cosmetics'}
            onClick={() =>
              onChange({
                ...state,
                department: toggleDepartmentFilter(state.department, 'cosmetics'),
              })
            }
            className={chipCls(
              state.department === 'cosmetics',
              'border-rose-700 bg-rose-700 text-white dark:border-rose-500 dark:bg-rose-600'
            )}
          >
            <Sparkles className="h-3 w-3" />
            <span>{getDepartmentMeta('cosmetics', lang).shortName}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(counts.cosmetics)})</span>
          </button>
        </div>
      )}

      {/* Status + Quick Attribute Chips (wrapped cleanly, never clipped) */}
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

        {showHasNotesChip && (
          <button
            type="button"
            aria-pressed={state.hasNotesOnly}
            onClick={() => onChange({ ...state, hasNotesOnly: !state.hasNotesOnly })}
            className={chipCls(
              state.hasNotesOnly,
              'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600'
            )}
          >
            <StickyNote className="h-3 w-3" />
            <span>{tr('یادداشت‌دار', 'Has Note')}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(counts.hasNotes)})</span>
          </button>
        )}

        {showDuplicatesChip && (
          <button
            type="button"
            aria-pressed={state.duplicatesOnly}
            onClick={() => onChange({ ...state, duplicatesOnly: !state.duplicatesOnly })}
            className={chipCls(
              state.duplicatesOnly,
              'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-600'
            )}
          >
            <AlertTriangle className="h-3 w-3" />
            <span>{tr('مشابه/تکراری', 'Duplicates')}</span>
            <span className="opacity-75 tabular-nums">({formatNumber(counts.duplicates)})</span>
          </button>
        )}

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

        {/* Toggle Date Range button */}
        {showAdvancedFilters && (
          <button
            type="button"
            aria-expanded={dateOpen}
            onClick={() => setDateOpen((prev) => !prev)}
            className={chipCls(
              dateOpen || hasDateRange,
              'border-teal-700 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300'
            )}
          >
            <CalendarRange className="h-3 w-3" />
            <span>{tr('بازه تاریخ', 'Date Range')}</span>
            {hasDateRange && <span className="h-1.5 w-1.5 rounded-full bg-teal-600 dark:bg-teal-400" />}
          </button>
        )}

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
                onChange({
                  ...state,
                  companyId: toggleCompanyFilter(state.companyId, state.companyId),
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-90 ${selectedCompanyColor.chipActive}`}
              title={tr('حذف فیلتر شرکت', 'Clear company filter')}
            >
              <span className="h-2 w-2 rounded-full bg-white" aria-hidden="true" />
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

      {/* Payment Method Chips */}
      {showAdvancedFilters && availableMethods.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {tr('روش پرداخت:', 'Payment:')}
          </span>
          <button
            type="button"
            aria-pressed={state.paymentMethod === 'all'}
            onClick={() => onChange({ ...state, paymentMethod: 'all' })}
            className={chipCls(
              state.paymentMethod === 'all',
              'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
            )}
          >
            <span>{tr('همه', 'All')}</span>
          </button>
          {availableMethods.map((method) => (
            <button
              key={method}
              type="button"
              aria-pressed={state.paymentMethod === method}
              onClick={() =>
                onChange({
                  ...state,
                  paymentMethod: togglePaymentMethodFilter(state.paymentMethod, method),
                })
              }
              className={chipCls(
                state.paymentMethod === method,
                'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
              )}
            >
              <span>{getPaymentMethodLabel(method, lang)}</span>
              <span className="opacity-75 tabular-nums">({formatNumber(counts.methods[method])})</span>
            </button>
          ))}
        </div>
      )}

      {/* Jalali Date Range Pickers */}
      {showAdvancedFilters && dateOpen && (
        <div className="grid gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-700/80 dark:bg-slate-950/50 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {tr('از تاریخ (شمسی):', 'From Date (Jalali):')}
            </span>
            <JalaliDateInput
              value={state.dateFrom}
              onChange={(dateFrom) => onChange({ ...state, dateFrom })}
              compact
              allowEmpty
            />
          </div>
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {tr('تا تاریخ (شمسی):', 'To Date (Jalali):')}
            </span>
            <JalaliDateInput
              value={state.dateTo}
              onChange={(dateTo) => onChange({ ...state, dateTo })}
              compact
              allowEmpty
            />
          </div>
        </div>
      )}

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
                    {formatPrimary(roundCurrency(filteredTotals.totalBilled))}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  {tr('پرداختی:', 'Paid:')}
                  <span className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatPrimary(roundCurrency(filteredTotals.totalPaid))}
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
                    {formatPrimary(roundCurrency(filteredTotals.totalRemaining))}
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
