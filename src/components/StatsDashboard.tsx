import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  ChartPie,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Clock,
  HandCoins,
  Layers,
  Pill,
  ReceiptText,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  COMPANY_ROLE_LABELS,
  DEPARTMENTS,
  STATUS_LABELS,
  type Company,
  type DepartmentId,
  type FactorComputed,
  type StatsScope,
} from '../types';
import {
  computeAnalytics,
  factorRowsInMonth,
  type CompanyStatRow,
} from '../lib/analytics';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatPercentWhole,
  formatToman,
} from '../lib/format';
import { Money } from './Money';
import { MonthFactorList } from './MonthFactorList';
import {
  KpiCard,
  MonthlyBarChart,
  PAYMENT_METHOD_STYLES,
  Panel,
  PeriodToggle,
  RankBadge,
  STATUS_BAR_COLORS,
  STATUS_DOT_COLORS,
  STATUS_PILL_COLORS,
  ShareBar,
  barWidth,
} from './charts';

interface StatsDashboardProps {
  scope: StatsScope;
  companies: Company[];
  factors: FactorComputed[];
  onScopeChange: (scope: StatsScope) => void;
  onBack: () => void;
  onSelectCompany: (department: DepartmentId, companyId: string) => void;
  onLoadSampleData: () => void;
}

const SCOPE_ORDER: StatsScope[] = ['all', 'medicine', 'cosmetics'];

const SCOPE_META: Record<
  StatsScope,
  {
    tabLabel: string;
    heroLabel: string;
    icon: typeof Layers;
    heroBg: string;
    glow: string;
    tabActive: string;
    emptyDescription: string;
  }
> = {
  all: {
    tabLabel: 'همه بخش‌ها',
    heroLabel: 'هر دو بخش',
    icon: Layers,
    heroBg: 'from-slate-900 via-slate-900 to-teal-950',
    glow: 'bg-teal-500/20',
    tabActive: 'bg-slate-900 text-white shadow-sm',
    emptyDescription:
      'هنوز فاکتوری در هیچ‌کدام از بخش‌ها ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار خرید، بدهی‌ها و روند ماهانه اینجا نمایش داده می‌شود.',
  },
  medicine: {
    tabLabel: 'دارو',
    heroLabel: 'بخش دارو',
    icon: Pill,
    heroBg: 'from-teal-950 via-teal-900 to-emerald-900',
    glow: 'bg-emerald-400/20',
    tabActive: 'bg-teal-700 text-white shadow-sm',
    emptyDescription:
      'هنوز فاکتوری در بخش دارو و محصولات دارویی ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار این بخش اینجا نمایش داده می‌شود.',
  },
  cosmetics: {
    tabLabel: 'آرایشی و بهداشتی',
    heroLabel: 'بخش آرایشی و بهداشتی',
    icon: Sparkles,
    heroBg: 'from-rose-950 via-rose-900 to-pink-900',
    glow: 'bg-pink-400/20',
    tabActive: 'bg-rose-600 text-white shadow-sm',
    emptyDescription:
      'هنوز فاکتوری در بخش آرایشی، بهداشتی و مراقبت شخصی ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار این بخش اینجا نمایش داده می‌شود.',
  },
};

function HeroStat({
  icon,
  label,
  hint,
  children,
}: {
  icon: ReactNode;
  label: string;
  hint: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 p-2.5 sm:block sm:p-3">
      <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-white/80">
        {icon}
        {label}
      </div>
      <div className="min-w-0 text-end sm:mt-1.5 sm:text-start">
        <div className="tabular-nums">{children}</div>
        <div className="mt-0.5 text-[11px] text-white/70 sm:mt-1">{hint}</div>
      </div>
    </div>
  );
}

interface SupplierRowProps {
  row: CompanyStatRow;
  rank: number;
  showDepartment: boolean;
  onSelect: () => void;
}

function SupplierRow({ row, rank, showDepartment, onSelect }: SupplierRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full items-start gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50"
    >
      <RankBadge rank={rank} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="truncate text-sm font-bold text-slate-900 group-hover:text-teal-700">
            {row.name}
          </span>
          <div className="shrink-0">
            <Money amount={row.totalBilled} className="text-xs font-bold text-slate-900 sm:text-sm" />
          </div>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-l from-teal-600 to-teal-400"
              style={{ width: barWidth(row.sharePct) }}
            />
          </div>
          <span className="w-9 shrink-0 text-end text-[10px] font-semibold text-slate-500 tabular-nums">
            {formatPercentWhole(row.sharePct)}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          {showDepartment && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                row.department === 'medicine'
                  ? 'bg-teal-50 text-teal-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {DEPARTMENTS[row.department].shortName}
            </span>
          )}
          <span>{COMPANY_ROLE_LABELS[row.role]}</span>
          <span className="text-slate-300">·</span>
          <span>{formatNumber(row.factorCount)} فاکتور</span>
          {row.lastFactorDate && (
            <>
              <span className="text-slate-300">·</span>
              <span>آخرین خرید: {formatDateJalali(row.lastFactorDate)}</span>
            </>
          )}
        </div>
      </div>
      <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
    </button>
  );
}

interface DebtRowProps {
  row: CompanyStatRow;
  rank: number;
  showDepartment: boolean;
  onSelect: () => void;
}

function DebtRow({ row, rank, showDepartment, onSelect }: DebtRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full items-start gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50"
    >
      <RankBadge rank={rank} tone="danger" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="truncate text-sm font-bold text-slate-900 group-hover:text-red-700">
            {row.name}
          </span>
          <div className="shrink-0">
            <Money
              amount={row.weOweRemaining}
              className="text-xs font-bold text-red-700 sm:text-sm"
              rialClassName="text-red-400"
            />
          </div>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-l from-red-600 to-rose-400"
            style={{ width: barWidth(row.debtSharePct) }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          {showDepartment && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                row.department === 'medicine'
                  ? 'bg-teal-50 text-teal-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {DEPARTMENTS[row.department].shortName}
            </span>
          )}
          <span>سهم از کل بدهی: {formatPercentWhole(row.debtSharePct)}</span>
          <span className="text-slate-300">·</span>
          <span>{formatPercentWhole(row.paidPct)} از خرید این شرکت پرداخت شده</span>
        </div>
      </div>
      <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
    </button>
  );
}

function ShowMoreButton({
  expanded,
  total,
  onToggle,
}: {
  expanded: boolean;
  total: number;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      {expanded ? 'نمایش کمتر' : `نمایش همه (${formatNumber(total)} مورد)`}
      {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
    </button>
  );
}

export function StatsDashboard({
  scope,
  companies,
  factors,
  onScopeChange,
  onBack,
  onSelectCompany,
  onLoadSampleData,
}: StatsDashboardProps) {
  const [monthsCount, setMonthsCount] = useState<6 | 12>(6);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [showAllSuppliers, setShowAllSuppliers] = useState(false);
  const [showAllDebtors, setShowAllDebtors] = useState(false);
  const [showAllFactors, setShowAllFactors] = useState(false);

  const stats = useMemo(
    () => computeAnalytics(companies, factors, scope, monthsCount),
    [companies, factors, scope, monthsCount]
  );

  const meta = SCOPE_META[scope];
  const ScopeIcon = meta.icon;

  const latestWithData = [...stats.monthlySeries].reverse().find((point) => point.factorCount > 0);
  const selectedMonth =
    stats.monthlySeries.find((point) => point.key === selectedMonthKey) ??
    latestWithData ??
    stats.monthlySeries[stats.monthlySeries.length - 1];
  const latestMonthKey = stats.monthlySeries[stats.monthlySeries.length - 1]?.key;
  const hasTrend = stats.monthlySeries.some(
    (point) => point.totalBilled > 0 || point.factorCount > 0
  );
  const selectedMonthFactors = selectedMonth
    ? factorRowsInMonth(stats.topFactors, selectedMonth.key)
    : [];

  const largest = stats.largestFactor;
  const scopedDepartment = scope === 'all' ? null : scope;
  const selectedMonthSharePct =
    stats.totalBilled > 0 && selectedMonth
      ? (selectedMonth.totalBilled / stats.totalBilled) * 100
      : 0;

  const visibleSuppliers = showAllSuppliers
    ? stats.topSuppliers
    : stats.topSuppliers.slice(0, 5);
  const visibleDebtors = showAllDebtors ? stats.debtors : stats.debtors.slice(0, 5);
  const visibleFactors = showAllFactors ? stats.topFactors : stats.topFactors.slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
      {/* Heading Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="بازگشت به بخش‌ها"
            title="بازگشت به بخش‌ها"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <ChartColumn className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900 sm:text-2xl">آمار و تحلیل</h1>
              <p className="text-xs text-slate-500 sm:text-sm">
                نمای کلی خرید، پرداخت‌ها، بدهی‌ها و روند خرید در طول زمان
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Scope Tabs */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="فیلتر بخش آمار"
          className="flex w-full rounded-xl border border-slate-200 bg-white p-1 shadow-xs sm:w-auto"
        >
          {SCOPE_ORDER.map((item) => {
            const itemMeta = SCOPE_META[item];
            const Icon = itemMeta.icon;
            const active = scope === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onScopeChange(item)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap sm:flex-none sm:px-4 sm:text-sm ${
                  active ? itemMeta.tabActive : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{itemMeta.tabLabel}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">
          همه مبالغ به تومان است و معادل ریالی زیر هر مبلغ نمایش داده می‌شود.
        </p>
      </div>

      {stats.factorCount === 0 ? (
        /* Empty state */
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ChartColumn className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-base font-bold text-slate-900 sm:text-lg">
            هنوز داده‌ای برای تحلیل وجود ندارد
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-slate-500">
            {meta.emptyDescription}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              بارگذاری داده‌های نمونه داروخانه
            </button>
            {scope !== 'all' && (
              <button
                type="button"
                onClick={() => onScopeChange('all')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                مشاهده آمار هر دو بخش
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Hero */}
          <section
            aria-label="خلاصه آمار"
            className={`mt-4 overflow-hidden rounded-2xl bg-gradient-to-bl ${meta.heroBg} p-5 text-white shadow-sm sm:p-6`}
          >
            <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <ScopeIcon className="h-3.5 w-3.5" />
                    مجموع خرید در {meta.heroLabel}
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                    {formatNumber(stats.factorCount)} فاکتور ·{' '}
                    {formatNumber(stats.activeCompanyCount)} تأمین‌کننده
                  </span>
                </div>
                <div className="mt-2">
                  <Money
                    amount={stats.totalBilled}
                    className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                    rialClassName="text-white/55"
                  />
                </div>

                <div className="mt-4 flex items-center justify-between text-[11px] text-white/70">
                  <span>پیشرفت تسویه</span>
                  <span className="font-semibold text-white">
                    {formatPercentWhole(stats.paidPct)} پرداخت‌شده
                  </span>
                </div>
                <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-emerald-400"
                    style={{ width: `${Math.min(100, Math.max(0, stats.paidPct))}%` }}
                    title={`پرداخت‌شده: ${formatToman(stats.totalPaid)}`}
                  />
                  <div
                    className="h-full bg-rose-400/80"
                    style={{ width: `${Math.min(100, Math.max(0, stats.remainingPct))}%` }}
                    title={`باقیمانده: ${formatToman(stats.totalRemaining)}`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-white/65">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    پرداخت‌شده
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400/80" />
                    باقیمانده
                  </span>
                  {stats.momChangePct !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-medium text-white/85">
                      {stats.momChangePct >= 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {stats.momChangePct === 0
                        ? 'بدون تغییر نسبت به ماه قبل'
                        : `${formatPercentWhole(Math.abs(stats.momChangePct))} ${
                            stats.momChangePct > 0 ? 'رشد' : 'کاهش'
                          } نسبت به ماه قبل`}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
                <HeroStat
                  icon={<Wallet className="h-3.5 w-3.5" />}
                  label="پرداخت‌شده"
                  hint={`${formatPercentWhole(stats.paidPct)} از کل خرید`}
                >
                  <Money
                    amount={stats.totalPaid}
                    className="text-sm font-bold text-emerald-200 sm:text-base"
                    rialClassName="text-emerald-200/50"
                  />
                </HeroStat>
                <HeroStat
                  icon={<CircleAlert className="h-3.5 w-3.5" />}
                  label="بدهی ما"
                  hint={
                    stats.indebtedCompanies > 0
                      ? `${formatNumber(stats.indebtedCompanies)} تأمین‌کننده طلبکار`
                      : 'بدون بدهی باز'
                  }
                >
                  <Money
                    amount={stats.weOweRemaining}
                    className="text-sm font-bold text-rose-200 sm:text-base"
                    rialClassName="text-rose-200/50"
                  />
                </HeroStat>
                <HeroStat
                  icon={<ReceiptText className="h-3.5 w-3.5" />}
                  label="میانگین هر فاکتور"
                  hint={`از ${formatNumber(stats.factorCount)} فاکتور`}
                >
                  <Money
                    amount={stats.avgFactor}
                    className="text-sm font-bold text-white sm:text-base"
                    rialClassName="text-white/50"
                  />
                </HeroStat>
              </div>
            </div>
          </section>

          {/* KPI Row */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              icon={CalendarDays}
              tint="bg-indigo-50 text-indigo-700"
              title="میانگین خرید ماهانه"
              sub={`بر اساس ${formatNumber(monthsCount)} ماه اخیر`}
            >
              <Money amount={stats.avgMonthly} className="text-base font-bold text-slate-900" />
            </KpiCard>
            <KpiCard
              icon={CircleCheck}
              tint="bg-emerald-50 text-emerald-700"
              title="وضعیت تسویه تأمین‌کنندگان"
              sub={
                stats.indebtedCompanies > 0
                  ? `${formatNumber(stats.indebtedCompanies)} تأمین‌کننده بدهی باز دارند`
                  : 'همه تأمین‌کنندگان تسویه شده‌اند'
              }
            >
              <div className="text-base font-bold text-slate-900">
                {formatNumber(stats.settledCompanies)} از {formatNumber(stats.activeCompanyCount)}{' '}
                <span className="text-xs font-medium text-slate-500">تأمین‌کننده تسویه‌شده</span>
              </div>
            </KpiCard>
            <KpiCard
              icon={Trophy}
              tint="bg-amber-50 text-amber-700"
              title="بزرگ‌ترین فاکتور"
              sub={
                largest
                  ? `#${formatNumber(largest.serialNumber)}${
                      largest.factorNumber ? ` (${largest.factorNumber})` : ''
                    } · ${largest.companyName}`
                  : '—'
              }
            >
              <Money
                amount={largest?.totalAmount ?? 0}
                className="text-base font-bold text-slate-900"
              />
            </KpiCard>
            <KpiCard
              icon={Clock}
              tint="bg-teal-50 text-teal-700"
              title="آخرین خرید"
              sub={
                stats.firstFactorDate
                  ? `اولین خرید: ${formatDateJalali(stats.firstFactorDate)}`
                  : undefined
              }
            >
              <div className="text-sm font-bold text-slate-900">
                {stats.lastFactorDate ? formatDateJalali(stats.lastFactorDate) : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {stats.lastFactorDate ? formatDateGregorian(stats.lastFactorDate) : ''}
              </div>
            </KpiCard>
          </div>

          {/* Trend + Mix */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              icon={<ChartColumn className="h-4 w-4" />}
              title="روند خرید ماهانه"
              subtitle={`مجموع مبالغ فاکتورها به تفکیک ماه شمسی در ${formatNumber(monthsCount)} ماه اخیر`}
              action={<PeriodToggle value={monthsCount} onChange={setMonthsCount} />}
            >
              <MonthlyBarChart
                series={stats.monthlySeries}
                selectedKey={selectedMonth?.key ?? ''}
                onSelect={setSelectedMonthKey}
                accent={scope === 'medicine' ? 'teal' : scope === 'cosmetics' ? 'rose' : 'indigo'}
                split={scope === 'all'}
              />

              {hasTrend && selectedMonth && (
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{selectedMonth.label}</span>
                      {selectedMonth.key === latestMonthKey && (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                          جدیدترین ماه
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatNumber(selectedMonth.factorCount)} فاکتور در این ماه
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-slate-500">خرید این ماه</div>
                      <div className="mt-0.5">
                        <Money
                          amount={selectedMonth.totalBilled}
                          className="text-sm font-bold text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">پرداخت‌شده</div>
                      <div className="mt-0.5">
                        <Money
                          amount={selectedMonth.totalPaid}
                          className="text-sm font-bold text-emerald-700"
                          rialClassName="text-emerald-600/70"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">باقیمانده</div>
                      <div className="mt-0.5">
                        <Money
                          amount={selectedMonth.totalRemaining}
                          className={`text-sm font-bold ${
                            selectedMonth.totalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                          rialClassName={
                            selectedMonth.totalRemaining > 0 ? 'text-red-400' : 'text-emerald-600/70'
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">
                        {scope === 'all' ? 'ترکیب خرید این ماه' : 'سهم از کل خرید'}
                      </div>
                      {scope === 'all' ? (
                        <div className="mt-1 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <span className="h-2 w-2 rounded-full bg-teal-600" />
                              دارو
                            </span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {formatToman(selectedMonth.medicineBilled)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <span className="h-2 w-2 rounded-full bg-rose-500" />
                              آرایشی
                            </span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {formatToman(selectedMonth.cosmeticsBilled)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                          {formatPercentWhole(selectedMonthSharePct)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Month drill-down: the factors behind this month's totals */}
                  <div className="mt-4 border-t border-slate-200/70 pt-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <h3 className="text-xs font-bold text-slate-700">
                        فاکتورهای {selectedMonth.label}
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        {selectedMonthFactors.length > 0
                          ? 'برای دیدن جزئیات و تسویه، روی هر فاکتور کلیک کنید'
                          : ''}
                      </span>
                    </div>
                    <MonthFactorList
                      rows={selectedMonthFactors}
                      showCompany
                      showDepartment={scope === 'all'}
                      onSelectCompany={onSelectCompany}
                    />
                  </div>
                </div>
              )}
            </Panel>

            <Panel
              icon={<ChartPie className="h-4 w-4" />}
              title="ترکیب خرید و وضعیت فاکتورها"
              subtitle={
                scope === 'all'
                  ? 'سهم هر بخش از خرید و وضعیت تسویه فاکتورها'
                  : 'وضعیت تسویه فاکتورهای این بخش'
              }
            >
              {scope === 'all' && (
                <>
                  <div className="space-y-4">
                    {stats.departmentBreakdown.map((dept) => {
                      const DeptIcon = dept.department === 'medicine' ? Pill : Sparkles;
                      return (
                        <div key={dept.department}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-md text-white ${
                                  dept.department === 'medicine' ? 'bg-teal-700' : 'bg-rose-600'
                                }`}
                              >
                                <DeptIcon className="h-3.5 w-3.5" />
                              </span>
                              {dept.shortName}
                            </span>
                            <span className="text-xs font-bold text-slate-900 tabular-nums">
                              {formatPercentWhole(dept.sharePct)}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <Money amount={dept.totalBilled} className="text-xs font-bold text-slate-800" />
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                dept.department === 'medicine' ? 'bg-teal-600' : 'bg-rose-500'
                              }`}
                              style={{ width: barWidth(dept.sharePct, 2) }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-[10px] text-slate-500">
                            <span>
                              {formatNumber(dept.factorCount)} فاکتور ·{' '}
                              {formatNumber(dept.companyCount)} شرکت
                            </span>
                            <span>{formatPercentWhole(dept.paidPct)} پرداخت‌شده</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="my-4 border-t border-slate-100" />
                </>
              )}

              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">وضعیت فاکتورها</h3>
                <span className="text-[10px] text-slate-500">بر اساس مبلغ فاکتور</span>
              </div>
              <ShareBar
                segments={stats.statusBreakdown.map((status) => ({
                  value: status.amount,
                  barClass: STATUS_BAR_COLORS[status.status],
                  label: `${status.label}: ${formatToman(status.amount)}`,
                }))}
              />
              <div className="mt-3 space-y-2.5">
                {stats.statusBreakdown.map((status) => (
                  <div key={status.status} className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT_COLORS[status.status]}`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-700">{status.label}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatNumber(status.count)} فاکتور · {formatPercentWhole(status.sharePct)}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <Money amount={status.amount} className="text-xs font-bold text-slate-800" />
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* Top Suppliers + Debt */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              icon={<Trophy className="h-4 w-4 text-amber-600" />}
              title="بیشترین خرید از کدام تأمین‌کننده؟"
              subtitle={
                scope === 'all'
                  ? 'مجموع خرید از هر شرکت در هر دو بخش'
                  : `مجموع خرید در بخش ${DEPARTMENTS[scopedDepartment ?? 'medicine'].shortName}`
              }
            >
              {stats.topSuppliers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
                  هنوز خریدی از تأمین‌کنندگان ثبت نشده است.
                </div>
              ) : (
                <>
                  <div className="-mx-1 space-y-0.5">
                    {visibleSuppliers.map((row, index) => (
                      <SupplierRow
                        key={row.companyId}
                        row={row}
                        rank={index + 1}
                        showDepartment={scope === 'all'}
                        onSelect={() => onSelectCompany(row.department, row.companyId)}
                      />
                    ))}
                  </div>
                  {stats.topSuppliers.length > 5 && (
                    <ShowMoreButton
                      expanded={showAllSuppliers}
                      total={stats.topSuppliers.length}
                      onToggle={() => setShowAllSuppliers((prev) => !prev)}
                    />
                  )}
                </>
              )}
            </Panel>

            <Panel
              icon={<HandCoins className="h-4 w-4 text-red-600" />}
              title="بدهی ما به چه کسانی است؟"
              subtitle="تأمین‌کنندگانی که بیشترین مانده بدهی ما را دارند"
            >
              {stats.debtors.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-8 text-center">
                  <CircleCheck className="h-8 w-8 text-emerald-500" />
                  <p className="mt-2 text-sm font-bold text-emerald-900">بدهی بازی ندارید</p>
                  <p className="mt-1 text-xs text-emerald-700/80">
                    همه فاکتورها کاملاً تسویه شده‌اند.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50/70 px-3 py-2 text-[11px] text-red-800">
                    <span>مجموع بدهی ما (فاکتورهای «ما بدهکاریم»)</span>
                    <span className="font-bold tabular-nums">{formatToman(stats.weOweRemaining)}</span>
                  </div>
                  <div className="-mx-1 space-y-0.5">
                    {visibleDebtors.map((row, index) => (
                      <DebtRow
                        key={row.companyId}
                        row={row}
                        rank={index + 1}
                        showDepartment={scope === 'all'}
                        onSelect={() => onSelectCompany(row.department, row.companyId)}
                      />
                    ))}
                  </div>
                  {stats.debtors.length > 5 && (
                    <ShowMoreButton
                      expanded={showAllDebtors}
                      total={stats.debtors.length}
                      onToggle={() => setShowAllDebtors((prev) => !prev)}
                    />
                  )}
                </>
              )}

              {stats.creditors.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-700">طلب ما از دیگران</h3>
                    <Money
                      amount={stats.theyOweRemaining}
                      className="text-xs font-bold text-indigo-700"
                      rialClassName="text-indigo-400"
                    />
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {stats.creditors.slice(0, 5).map((row) => (
                      <button
                        key={row.companyId}
                        type="button"
                        onClick={() => onSelectCompany(row.department, row.companyId)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-start text-xs hover:bg-slate-100/70"
                      >
                        <span className="truncate font-semibold text-slate-700">{row.name}</span>
                        <Money
                          amount={row.theyOweRemaining}
                          className="shrink-0 text-xs font-bold text-indigo-700"
                          rialClassName="text-indigo-400"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>

          {/* Payment Methods + Largest Factors */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              icon={<Wallet className="h-4 w-4" />}
              title="روش‌های پرداخت"
              subtitle="مجموع پرداخت‌های ثبت‌شده به تفکیک روش پرداخت"
            >
              {stats.paymentMethods.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
                  هنوز پرداختی ثبت نشده است.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      مجموع پرداخت‌ها ({formatNumber(stats.paymentCount)} مورد)
                    </span>
                    <Money
                      amount={stats.paymentTotal}
                      className="text-sm font-bold text-emerald-700"
                      rialClassName="text-emerald-600/70"
                    />
                  </div>
                  <div className="mt-3">
                    <ShareBar
                      segments={stats.paymentMethods.map((method) => ({
                        value: method.amount,
                        barClass: PAYMENT_METHOD_STYLES[method.method].bar,
                        label: `${method.label}: ${formatToman(method.amount)}`,
                      }))}
                    />
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {stats.paymentMethods.map((method) => (
                      <div key={method.method} className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              PAYMENT_METHOD_STYLES[method.method].badge
                            }`}
                          >
                            {method.label}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {formatNumber(method.count)} پرداخت ·{' '}
                            {formatPercentWhole(method.sharePct)}
                          </span>
                        </div>
                        <Money
                          amount={method.amount}
                          className="shrink-0 text-xs font-bold text-slate-800"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Panel>

            <Panel
              icon={<ReceiptText className="h-4 w-4" />}
              title="بزرگ‌ترین فاکتورها"
              subtitle="بزرگ‌ترین فاکتورهای ثبت‌شده بر اساس مبلغ کل"
            >
              {stats.topFactors.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
                  هنوز فاکتوری ثبت نشده است.
                </div>
              ) : (
                <>
                  <div className="-mx-1 space-y-0.5">
                    {visibleFactors.map((factor, index) => (
                      <button
                        key={factor.id}
                        type="button"
                        onClick={() => onSelectCompany(factor.department, factor.companyId)}
                        className="group flex w-full items-start gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50"
                      >
                        <RankBadge rank={index + 1} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <span className="truncate text-sm font-bold text-slate-900 group-hover:text-teal-700">
                              #{formatNumber(factor.serialNumber)}
                              {factor.factorNumber && (
                                <span className="ms-1 text-[11px] font-normal text-slate-400">
                                  {factor.factorNumber}
                                </span>
                              )}
                              <span className="font-medium text-slate-500">
                                {' '}
                                · {factor.companyName}
                              </span>
                            </span>
                            <div className="shrink-0">
                              <Money
                                amount={factor.totalAmount}
                                className="text-xs font-bold text-slate-900 sm:text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                            {scope === 'all' && (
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
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-indigo-500/80"
                                style={{ width: barWidth(factor.sharePct) }}
                              />
                            </div>
                            <span className="shrink-0 text-[10px] font-semibold text-slate-500 tabular-nums">
                              {formatPercentWhole(factor.sharePct)} از کل خرید
                            </span>
                          </div>
                        </div>
                        <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
                      </button>
                    ))}
                  </div>
                  {stats.topFactors.length > 5 && (
                    <ShowMoreButton
                      expanded={showAllFactors}
                      total={stats.topFactors.length}
                      onToggle={() => setShowAllFactors((prev) => !prev)}
                    />
                  )}
                </>
              )}
            </Panel>
          </div>

          <p className="mt-5 text-center text-xs leading-5 text-slate-500">
            آمار بر اساس فاکتورها و پرداخت‌های ثبت‌شده محاسبه می‌شود · همه مبالغ به تومان است (۱ تومان =
            ۱۰ ریال)
          </p>
        </>
      )}
    </div>
  );
}
