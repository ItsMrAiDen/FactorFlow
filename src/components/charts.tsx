import { useState, type ComponentType, type ReactNode } from 'react';
import {
  ArrowDownUp,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  type AnalyticsPeriod,
  type CustomDateRange,
  type FactorBalanceState,
  type FactorComputed,
  type FactorSortMode,
  type FactorStatus,
  type PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import {
  ANALYTICS_PERIOD_ORDER,
  getAnalyticsPeriodLabel,
  type MethodStat,
  type MonthlyPoint,
  type PaymentStatItem,
} from '../lib/analytics';
import {
  formatDateGregorian,
  formatDateJalali,
  formatMoney,
  formatNumber,
  formatPercentWhole,
  formatToman,
} from '../lib/format';
import { getBalanceStateLabel, getDepartmentMeta, useLang } from '../lib/i18n';
import { Money } from './Money';

export const BALANCE_PILL_COLORS: Record<FactorBalanceState, string> = {
  we_owe: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  they_owe: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  settled: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  overpaid_we_are_owed: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  overpaid_we_owe: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

/**
 * Direction badge that reflects the *effective* balance after payments:
 * fully settled factors no longer claim "we owe", and overpaid factors show
 * who is now owed the excess.
 */
export function BalanceStatePill({
  factor,
  className = '',
}: {
  factor: Pick<FactorComputed, 'direction' | 'overpaidAmount' | 'remainingAmount' | 'status'>;
  className?: string;
}) {
  const { lang } = useLang();
  const state = getFactorBalanceState(factor);
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
        BALANCE_PILL_COLORS[state]
      } ${className}`}
    >
      {getBalanceStateLabel(state, lang)}
    </span>
  );
}

export const STATUS_BAR_COLORS: Record<FactorStatus, string> = {
  settled: 'bg-emerald-500',
  partial: 'bg-amber-500',
  unpaid: 'bg-red-500',
};

export const STATUS_DOT_COLORS: Record<FactorStatus, string> = {
  settled: 'bg-emerald-500',
  partial: 'bg-amber-500',
  unpaid: 'bg-red-500',
};

export const STATUS_PILL_COLORS: Record<FactorStatus, string> = {
  settled: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  partial: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  unpaid: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
};

export interface PaymentMethodStyle {
  bar: string;
  badge: string;
}

export const PAYMENT_METHOD_STYLES: Record<PaymentMethod, PaymentMethodStyle> = {
  Cash: { bar: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  'Bank Transfer': { bar: 'bg-sky-500', badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
  Card: { bar: 'bg-violet-500', badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300' },
  Check: { bar: 'bg-amber-500', badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  Other: { bar: 'bg-slate-400 dark:bg-slate-500', badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
};

/** CSS width for a progress/share bar; keeps tiny non-zero values visible. */
export function barWidth(pct: number, minimum = 3): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  return `${Math.min(100, Math.max(minimum, pct))}%`;
}

interface PanelProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ title, subtitle, icon, action, children, className = '' }: PanelProps) {
  return (
    <section
      className={`flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon && (
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400 sm:text-xs">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}

interface KpiCardProps {
  icon: ComponentType<{ className?: string }>;
  tint: string;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
}

export function KpiCard({ icon: Icon, tint, title, sub, children }: KpiCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tint}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</span>
      </div>
      <div className="mt-2.5">{children}</div>
      {sub && <div className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  );
}

interface PeriodSelectorProps {
  period: AnalyticsPeriod;
  customRange: CustomDateRange;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  onCustomRangeChange: (next: CustomDateRange) => void;
}

export function PeriodSelector({
  period,
  customRange,
  onPeriodChange,
  onCustomRangeChange,
}: PeriodSelectorProps) {
  const { lang, isFa, tr } = useLang();

  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label={tr('انتخاب بازه زمانی آمار', 'Select analytics timeframe')}
        className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-950"
      >
        {ANALYTICS_PERIOD_ORDER.map((item) => {
          const active = period === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onPeriodChange(item)}
              aria-pressed={active}
              className={`inline-flex min-h-7 items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                active
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-teal-600 dark:text-white'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              {item === 'custom' && <CalendarDays className="h-3 w-3" aria-hidden="true" />}
              <span>{getAnalyticsPeriodLabel(item, lang)}</span>
            </button>
          );
        })}
      </div>

      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/50">
          <div className="flex items-center gap-1.5">
            <label htmlFor="custom-range-from" className="font-semibold text-slate-600 dark:text-slate-300">
              {tr('از:', 'From:')}
            </label>
            <input
              id="custom-range-from"
              type="date"
              value={customRange.from}
              onChange={(e) => onCustomRangeChange({ ...customRange, from: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {isFa && customRange.from && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                ({formatDateJalali(customRange.from)})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="custom-range-to" className="font-semibold text-slate-600 dark:text-slate-300">
              {tr('تا:', 'To:')}
            </label>
            <input
              id="custom-range-to"
              type="date"
              value={customRange.to}
              onChange={(e) => onCustomRangeChange({ ...customRange, to: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {isFa && customRange.to && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                ({formatDateJalali(customRange.to)})
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface FactorSortControlProps {
  value: FactorSortMode;
  onChange: (mode: FactorSortMode) => void;
}

export function FactorSortControl({ value, onChange }: FactorSortControlProps) {
  const { tr } = useLang();
  const options: Array<{ mode: FactorSortMode; label: string }> = [
    { mode: 'amount_desc', label: tr('مبلغ', 'Amount') },
    { mode: 'amount_asc', label: tr('کمترین مبلغ', 'Lowest') },
    { mode: 'date_desc', label: tr('جدیدترین', 'Newest') },
    { mode: 'date_asc', label: tr('قدیمی‌ترین', 'Oldest') },
    { mode: 'remaining_desc', label: tr('بیشترین باقیمانده', 'Balance') },
    { mode: 'paid_desc', label: tr('بیشترین پرداختی', 'Paid') },
  ];
  return (
    <div
      role="group"
      aria-label={tr('مرتب‌سازی فاکتورها', 'Sort factors')}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-950"
    >
      <span className="inline-flex items-center gap-1 px-1.5 text-slate-500 dark:text-slate-400">
        <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
      </span>
      {options.map((opt) => {
        const active = value === opt.mode;
        return (
          <button
            key={opt.mode}
            type="button"
            onClick={() => onChange(opt.mode)}
            aria-pressed={active}
            className={`rounded-lg px-2 py-1 transition-colors ${
              active
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface RankBadgeProps {
  rank: number;
  tone?: 'gold' | 'danger';
}

export function RankBadge({ rank, tone = 'gold' }: RankBadgeProps) {
  let cls = 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  if (tone === 'danger') {
    if (rank === 1) cls = 'bg-red-100 text-red-700 ring-red-200 dark:bg-red-950/70 dark:text-red-300 dark:ring-red-800';
    else if (rank === 2) cls = 'bg-orange-100 text-orange-700 ring-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:ring-orange-800';
    else if (rank === 3) cls = 'bg-amber-100 text-amber-800 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800';
  } else if (rank === 1) {
    cls = 'bg-amber-100 text-amber-800 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800';
  } else if (rank === 2) {
    cls = 'bg-slate-200 text-slate-700 ring-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-600';
  } else if (rank === 3) {
    cls = 'bg-orange-100 text-orange-800 ring-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:ring-orange-800';
  }
  return (
    <span
      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${cls} ${
        rank <= 3 ? 'ring-1' : ''
      }`}
    >
      {formatNumber(rank)}
    </span>
  );
}

export interface ShareSegment {
  value: number;
  barClass: string;
  label?: string;
}

interface ShareBarProps {
  segments: ShareSegment[];
  className?: string;
}

export function ShareBar({ segments, className = 'h-2.5' }: ShareBarProps) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  return (
    <div className={`flex w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}>
      {total > 0 ? (
        segments
          .filter((segment) => segment.value > 0)
          .map((segment, index) => (
            <div
              key={index}
              className={`h-full ${segment.barClass}`}
              style={{ width: `${(segment.value / total) * 100}%` }}
              title={segment.label}
            />
          ))
      ) : (
        <div className="h-full w-full bg-slate-200 dark:bg-slate-700" />
      )}
    </div>
  );
}

const SINGLE_BAR_GRADIENTS = {
  teal: 'from-teal-700 to-teal-500',
  rose: 'from-rose-600 to-rose-400',
  indigo: 'from-indigo-700 to-indigo-500',
} as const;

interface MonthlyBarChartProps {
  series: MonthlyPoint[];
  selectedKeys: string[];
  onToggleKey: (key: string) => void;
  onClearSelection?: () => void;
  accent?: keyof typeof SINGLE_BAR_GRADIENTS;
  /** When true, each bar is stacked into medicine (teal) + cosmetics (rose). */
  split?: boolean;
  chartHeight?: number;
}

export function MonthlyBarChart({
  series,
  selectedKeys,
  onToggleKey,
  onClearSelection,
  accent = 'teal',
  split = false,
  chartHeight = 156,
}: MonthlyBarChartProps) {
  const { lang, tr } = useLang();
  const max = Math.max(...series.map((point) => point.totalBilled), 0);
  const hasData = max > 0;
  const selectedSet = new Set(selectedKeys);
  const hasSelection = selectedSet.size > 0;
  const selectedBuckets = series.filter((point) => selectedSet.has(point.key));

  if (!hasData) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
        <ChartColumn className="h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          {tr('در این بازه فاکتوری ثبت نشده است', 'No factors recorded in this period')}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'بازه زمانی دیگری را انتخاب کنید یا فاکتور جدید ثبت نمایید.',
            'Select another timeframe or add new factors to see the chart.'
          )}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {split && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
                {getDepartmentMeta('medicine', lang).shortName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                {getDepartmentMeta('cosmetics', lang).shortName}
              </span>
            </>
          )}
          <span>
            {hasSelection
              ? tr(
                  `${formatNumber(selectedBuckets.length)} ستون انتخاب شده (برای افزودن یا حذف کلیک کنید)`,
                  `${selectedBuckets.length} selected (click bars to add/remove)`
                )
              : tr(
                  'برای فیلتر روی یک یا چند ستون کلیک کنید · بدون انتخاب = نمای کلی کل بازه',
                  'Click one or more bars to filter · None selected = overall period view'
                )}
          </span>
        </div>

        {hasSelection && onClearSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <X className="h-3 w-3" />
            {tr('نمایش کل بازه', 'Clear Filter (All)')}
          </button>
        )}
      </div>

      {hasSelection && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {selectedBuckets.map((point) => (
            <button
              key={point.key}
              type="button"
              onClick={() => onToggleKey(point.key)}
              className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <span>{point.label}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <div className="flex min-w-full items-stretch gap-1 sm:gap-2">
          {series.map((point) => {
            const selected = selectedSet.has(point.key);
            const dimmed = hasSelection && !selected;
            const totalPx =
              point.totalBilled > 0
                ? Math.max(6, Math.round((point.totalBilled / max) * chartHeight))
                : 4;
            const medicinePx =
              point.totalBilled > 0
                ? Math.min(
                    totalPx,
                    Math.round((point.medicineBilled / point.totalBilled) * totalPx)
                  )
                : 0;
            const cosmeticsPx = Math.max(0, totalPx - medicinePx);
            const factorWord = tr('فاکتور', point.factorCount === 1 ? 'factor' : 'factors');

            const hasSubLabel = Boolean(point.subLabel);

            return (
              <button
                key={point.key}
                type="button"
                onClick={() => onToggleKey(point.key)}
                aria-pressed={selected}
                aria-label={`${point.label}: ${formatMoney(point.totalBilled)} ${tr('در', 'across')} ${formatNumber(point.factorCount)} ${factorWord}`}
                title={`${point.label}: ${formatMoney(point.totalBilled)} · ${formatNumber(point.factorCount)} ${factorWord}`}
                className={`group flex flex-1 flex-col items-center gap-1.5 rounded-xl px-1 pb-1.5 pt-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  hasSubLabel ? 'min-w-[58px] sm:min-w-[70px]' : 'min-w-[34px]'
                } ${
                  selected
                    ? 'bg-slate-100/90 ring-1 ring-slate-300 dark:bg-slate-800/90 dark:ring-slate-600'
                    : dimmed
                      ? 'opacity-45 hover:bg-slate-50 hover:opacity-85 dark:hover:bg-slate-800/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div
                  className="flex w-full items-end justify-center"
                  style={{ height: chartHeight }}
                >
                  {point.totalBilled > 0 ? (
                    <div
                      className={`flex w-5 flex-col justify-end overflow-hidden rounded-t-lg sm:w-8 ${
                        selected ? 'ring-2 ring-teal-500/40 ring-offset-1 dark:ring-offset-slate-900' : ''
                      }`}
                      style={{ height: totalPx }}
                    >
                      {split ? (
                        <>
                          {cosmeticsPx > 0 && (
                            <div
                              className="w-full bg-gradient-to-t from-rose-600 to-rose-400"
                              style={{ height: cosmeticsPx }}
                            />
                          )}
                          {medicinePx > 0 && (
                            <div
                              className="w-full bg-gradient-to-t from-teal-700 to-teal-500"
                              style={{ height: medicinePx }}
                            />
                          )}
                        </>
                      ) : (
                        <div
                          className={`h-full w-full bg-gradient-to-t ${SINGLE_BAR_GRADIENTS[accent]}`}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="h-1 w-5 rounded-full bg-slate-200 dark:bg-slate-700 sm:w-8" />
                  )}
                </div>
                <span
                  className={`block max-w-full text-center text-[10px] leading-tight sm:text-[11px] ${
                    hasSubLabel ? 'whitespace-nowrap' : 'truncate'
                  } ${
                    selected
                      ? 'font-bold text-slate-900 dark:text-slate-100'
                      : 'font-medium text-slate-500 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200'
                  }`}
                >
                  <span>{point.name}</span>
                  {point.subLabel && (
                    <span className="mt-0.5 block text-[9px] font-normal opacity-80 sm:text-[10px]">
                      {point.subLabel}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface InteractivePaymentMethodsProps {
  methods: MethodStat[];
  paymentCount: number;
  paymentTotal: number;
  emptyText: string;
  showCompany?: boolean;
  onSelectPayment: (payment: PaymentStatItem) => void;
}

export function InteractivePaymentMethods({
  methods,
  paymentCount,
  paymentTotal,
  emptyText,
  showCompany = false,
  onSelectPayment,
}: InteractivePaymentMethodsProps) {
  const { isFa, tr } = useLang();
  const [expandedMethod, setExpandedMethod] = useState<PaymentMethod | null>(null);
  const RowChevron = isFa ? ChevronLeft : ChevronRight;

  if (methods.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            `مجموع پرداخت‌ها (${formatNumber(paymentCount)} مورد) · برای دیدن پرداخت‌ها کلیک کنید`,
            `Total Payments (${formatNumber(paymentCount)}) · Click a method to inspect payments`
          )}
        </span>
        <Money
          amount={paymentTotal}
          className="text-sm font-bold text-emerald-700 dark:text-emerald-400"
          rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
        />
      </div>
      <div className="mt-3">
        <ShareBar
          segments={methods.map((method) => ({
            value: method.amount,
            barClass: PAYMENT_METHOD_STYLES[method.method].bar,
            label: `${method.label}: ${formatToman(method.amount)}`,
          }))}
        />
      </div>
      <div className="mt-3 space-y-2">
        {methods.map((method) => {
          const isOpen = expandedMethod === method.method;
          return (
            <div
              key={method.method}
              className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30"
            >
              <button
                type="button"
                onClick={() => setExpandedMethod(isOpen ? null : method.method)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/70"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      PAYMENT_METHOD_STYLES[method.method].badge
                    }`}
                  >
                    {method.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatNumber(method.count)}{' '}
                    {tr('پرداخت', method.count === 1 ? 'payment' : 'payments')} ·{' '}
                    {formatPercentWhole(method.sharePct)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Money
                    amount={method.amount}
                    className="text-xs font-bold text-slate-800 dark:text-slate-100"
                  />
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="space-y-1 border-t border-slate-200/70 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                  {method.payments.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPayment(p)}
                      className="group flex w-full items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 text-start text-xs transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:hover:border-teal-800 dark:hover:bg-teal-950/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            <Wallet className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            {formatToman(p.amount)}
                          </span>
                          <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            #{formatNumber(p.factorSerial)}
                            {p.factorNumber ? ` (${p.factorNumber})` : ''}
                          </span>
                          {showCompany && (
                            <span className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              · {p.companyName}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <span>{isFa ? formatDateJalali(p.datePaid) : formatDateGregorian(p.datePaid)}</span>
                          {p.reference && <span>· {tr('مرجع:', 'Ref:')} {p.reference}</span>}
                          {p.notes && <span className="truncate">· {p.notes}</span>}
                        </div>
                      </div>
                      <RowChevron className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-teal-600 dark:text-slate-600 dark:group-hover:text-teal-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
