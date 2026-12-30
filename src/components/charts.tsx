import type { ComponentType, ReactNode } from 'react';
import { ChartColumn } from 'lucide-react';
import {
  type FactorBalanceState,
  type FactorComputed,
  type FactorStatus,
  type PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import type { MonthlyPoint } from '../lib/analytics';
import { formatMoney, formatNumber } from '../lib/format';
import { getBalanceStateLabel, getDepartmentMeta, useLang } from '../lib/i18n';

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
            {subtitle && <p className="mt-0.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400 sm:text-xs">{subtitle}</p>}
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

interface PeriodToggleProps {
  value: 6 | 12;
  onChange: (value: 6 | 12) => void;
}

export function PeriodToggle({ value, onChange }: PeriodToggleProps) {
  const { tr } = useLang();
  return (
    <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-950">
      {([6, 12] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          aria-pressed={value === m}
          className={`rounded-md px-2.5 py-1 transition-colors ${
            value === m ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {formatNumber(m)} {tr('ماه', 'mo')}
        </button>
      ))}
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
  selectedKey: string;
  onSelect: (key: string) => void;
  accent?: keyof typeof SINGLE_BAR_GRADIENTS;
  /** When true, each bar is stacked into medicine (teal) + cosmetics (rose). */
  split?: boolean;
  chartHeight?: number;
}

export function MonthlyBarChart({
  series,
  selectedKey,
  onSelect,
  accent = 'teal',
  split = false,
  chartHeight = 156,
}: MonthlyBarChartProps) {
  const { lang, tr } = useLang();
  const max = Math.max(...series.map((point) => point.totalBilled), 0);
  const hasData = max > 0;

  if (!hasData) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
        <ChartColumn className="h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          {tr('در این بازه فاکتوری ثبت نشده است', 'No factors recorded in this period')}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'با ثبت فاکتورهای جدید، روند خرید ماهانه اینجا نمایش داده می‌شود.',
            'Monthly purchasing trends will appear here once new factors are added.'
          )}
        </p>
      </div>
    );
  }

  return (
    <div>
      {split && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            {getDepartmentMeta('medicine', lang).shortName}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            {getDepartmentMeta('cosmetics', lang).shortName}
          </span>
        </div>
      )}

      <div className="flex items-stretch gap-1 sm:gap-2.5">
        {series.map((point) => {
          const selected = point.key === selectedKey;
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

          return (
            <button
              key={point.key}
              type="button"
              onClick={() => onSelect(point.key)}
              aria-pressed={selected}
              aria-label={`${point.label}: ${formatMoney(point.totalBilled)} ${tr('در', 'across')} ${formatNumber(point.factorCount)} ${factorWord}`}
              title={`${point.label}: ${formatMoney(point.totalBilled)} · ${formatNumber(point.factorCount)} ${factorWord}`}
              className={`group flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl px-0.5 pb-1.5 pt-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                selected ? 'bg-slate-100/80 dark:bg-slate-800/80' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div
                className="flex w-full items-end justify-center"
                style={{ height: chartHeight }}
              >
                {point.totalBilled > 0 ? (
                  <div
                    className={`flex w-7 flex-col justify-end overflow-hidden rounded-t-lg sm:w-9 ${
                      selected ? 'ring-2 ring-slate-900/10 ring-offset-1' : ''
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
                  <div className="h-1 w-7 rounded-full bg-slate-200 dark:bg-slate-700 sm:w-9" />
                )}
              </div>
              <span
                className={`max-w-full truncate text-[10px] sm:text-[11px] ${
                  selected
                    ? 'font-bold text-slate-900 dark:text-slate-100'
                    : 'font-medium text-slate-500 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200'
                }`}
              >
                {point.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
