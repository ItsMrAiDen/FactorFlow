import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChartColumn,
  ChartPie,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Clock,
  HandCoins,
  Layers,
  Package,
  Pencil,
  Pill,
  ReceiptText,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  type AnalyticsPeriod,
  type Company,
  type DepartmentId,
  type FactorBalanceState,
  type FactorComputed,
  type FactorStatus,
  type StatsScope,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { useCompanyColor } from '../lib/companyColors';
import {
  computeFactorFilterCounts,
  defaultFactorFilterState,
  hasActiveFactorFilters,
  matchesFactorFilter,
  toggleBalanceFilter,
  toggleCompanyFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from '../lib/factorFilters';
import {
  computeAnalytics,
  defaultAnalyticsUiState,
  getAnalyticsPeriodLabel,
  sortFactorRows,
  type AnalyticsUiState,
  type CompanyStatRow,
} from '../lib/analytics';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatPercentWhole,
  formatToman,
} from '../lib/format';
import {
  getCompanyRoleLabel,
  getDepartmentMeta,
  useLang,
} from '../lib/i18n';
import { Money } from './Money';
import { MonthFactorList } from './MonthFactorList';
import {
  CompanyTagButton,
  DepartmentTagButton,
  FactorFilterBar,
  FilterableBalancePill,
  FilterableStatusPill,
  HasNoteBadge,
  NOTED_CARD_CLASS,
} from './FactorFilterBar';
import {
  FactorSortControl,
  InteractivePaymentMethods,
  KpiCard,
  MonthlyBarChart,
  Panel,
  PeriodSelector,
  RankBadge,
  STATUS_BAR_COLORS,
  STATUS_DOT_COLORS,
  ShareBar,
  barWidth,
} from './charts';

interface StatsDashboardProps {
  scope: StatsScope;
  companies: Company[];
  factors: FactorComputed[];
  uiState?: AnalyticsUiState;
  onUiStateChange?: (next: AnalyticsUiState) => void;
  factorFilters?: FactorFilterState;
  onFactorFiltersChange?: (next: FactorFilterState) => void;
  onScopeChange: (scope: StatsScope) => void;
  onBack: () => void;
  onSelectCompany: (department: DepartmentId, companyId: string) => void;
  onSelectFactor: (factorId: string, paymentId?: string) => void;
  onEditFactor: (factorId: string) => void;
  onLoadSampleData: () => void;
}

const SCOPE_ORDER: StatsScope[] = ['all', 'medicine', 'cosmetics'];

const SCOPE_STYLES: Record<
  StatsScope,
  {
    icon: typeof Layers;
    heroBg: string;
    tabActive: string;
  }
> = {
  all: {
    icon: Layers,
    heroBg: 'from-slate-900 via-slate-900 to-teal-950',
    tabActive: 'bg-slate-900 text-white shadow-sm dark:bg-teal-600',
  },
  medicine: {
    icon: Pill,
    heroBg: 'from-teal-950 via-teal-900 to-emerald-900',
    tabActive: 'bg-teal-700 text-white shadow-sm dark:bg-teal-600',
  },
  cosmetics: {
    icon: Sparkles,
    heroBg: 'from-rose-950 via-rose-900 to-pink-900',
    tabActive: 'bg-rose-600 text-white shadow-sm',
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
        <span>{label}</span>
      </div>
      <div className="min-w-0 text-end sm:mt-1.5 sm:text-start">
        <div className="tabular-nums">{children}</div>
        <div className="mt-0.5 text-[11px] text-white/70 sm:mt-1">{hint}</div>
      </div>
    </div>
  );
}

function SupplierRankList({
  rows,
  mode,
  showDepartment,
  onSelectCompany,
}: {
  rows: CompanyStatRow[];
  mode: 'volume' | 'debt';
  showDepartment: boolean;
  onSelectCompany: (department: DepartmentId, companyId: string) => void;
}) {
  const isDebt = mode === 'debt';

  return (
    <div className="-mx-1 space-y-0.5">
      {rows.map((row, index) => (
        <SupplierRankRow
          key={row.companyId}
          row={row}
          index={index}
          isDebt={isDebt}
          showDepartment={showDepartment}
          onSelectCompany={onSelectCompany}
        />
      ))}
    </div>
  );
}

function SupplierRankRow({
  row,
  index,
  isDebt,
  showDepartment,
  onSelectCompany,
}: {
  row: CompanyStatRow;
  index: number;
  isDebt: boolean;
  showDepartment: boolean;
  onSelectCompany: (department: DepartmentId, companyId: string) => void;
}) {
  const { lang, isFa, tr } = useLang();
  const RowChevron = isFa ? ChevronLeft : ChevronRight;
  const color = useCompanyColor(row.companyId, row.department);
  const value = isDebt ? row.weOweRemaining : row.totalBilled;
  const pct = isDebt ? row.debtSharePct : row.sharePct;

  return (
    <button
      type="button"
      onClick={() => onSelectCompany(row.department, row.companyId)}
      className="group flex w-full items-start gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-start transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-800/60"
    >
      <RankBadge rank={index + 1} tone={isDebt ? 'danger' : 'gold'} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color.dot}`} aria-hidden="true" />
            <span
              className={`truncate text-sm font-bold text-slate-900 dark:text-slate-100 ${
                isDebt
                  ? 'group-hover:text-red-700 dark:group-hover:text-red-400'
                  : 'group-hover:text-teal-700 dark:group-hover:text-teal-400'
              }`}
            >
              {row.name}
            </span>
          </span>
          <div className="shrink-0">
            <Money
              amount={value}
              className={`text-xs font-bold sm:text-sm ${
                isDebt
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
              rialClassName={isDebt ? 'text-red-400 dark:text-red-400/80' : undefined}
            />
          </div>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${color.bar}`}
              style={{ width: barWidth(pct) }}
            />
          </div>
          <span className="w-9 shrink-0 text-end text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
            {formatPercentWhole(pct)}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          {showDepartment && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                row.department === 'medicine'
                  ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {getDepartmentMeta(row.department, lang).shortName}
            </span>
          )}
          <span>{getCompanyRoleLabel(row.role, lang)}</span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            {formatNumber(row.factorCount)}{' '}
            {tr('فاکتور', row.factorCount === 1 ? 'factor' : 'factors')}
          </span>
          {isDebt ? (
            <>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span>
                {tr('کل خرید:', 'Total billed:')} {formatToman(row.totalBilled)}
              </span>
            </>
          ) : (
            row.totalRemaining > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-medium text-red-700 dark:text-red-400">
                  {tr('مانده:', 'Due:')} {formatToman(row.totalRemaining)}
                </span>
              </>
            )
          )}
        </div>
      </div>
      <RowChevron className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500 dark:text-slate-600 dark:group-hover:text-slate-300" />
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
  const { tr } = useLang();
  return (
    <button
      type="button"
      onClick={onToggle}
      className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
    >
      {expanded
        ? tr('نمایش کمتر', 'Show Less')
        : tr(`نمایش همه (${formatNumber(total)} مورد)`, `Show All (${total})`)}
      {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
    </button>
  );
}

export function StatsDashboard({
  scope,
  companies,
  factors,
  uiState,
  onUiStateChange,
  factorFilters,
  onFactorFiltersChange,
  onScopeChange,
  onBack,
  onSelectCompany,
  onSelectFactor,
  onEditFactor,
  onLoadSampleData,
}: StatsDashboardProps) {
  const { lang, isFa, tr } = useLang();
  const [localUi, setLocalUi] = useState<AnalyticsUiState>(() => defaultAnalyticsUiState());
  const activeUi = uiState ?? localUi;
  const setActiveUi = onUiStateChange ?? setLocalUi;
  const [localFilter, setLocalFilter] = useState<FactorFilterState>(() =>
    defaultFactorFilterState()
  );
  const activeFilter = factorFilters ?? localFilter;
  const setActiveFilter = onFactorFiltersChange ?? setLocalFilter;
  const { period, customRange, selectedKeys, factorSort, drilldownSort } = activeUi;
  const [showAllSuppliers, setShowAllSuppliers] = useState(false);
  const [showAllDebtors, setShowAllDebtors] = useState(false);
  const [showAllFactors, setShowAllFactors] = useState(false);

  const hasAnyFactorsInScope = useMemo(
    () => factors.some((f) => scope === 'all' || f.department === scope),
    [factors, scope]
  );

  const stats = useMemo(
    () =>
      computeAnalytics(companies, factors, scope, {
        period,
        customRange,
        selectedKeys,
        lang,
      }),
    [companies, factors, scope, period, customRange, selectedKeys, lang]
  );

  const filterCounts = useMemo(() => {
    const base =
      activeFilter.companyId !== 'all'
        ? stats.topFactors.filter((r) => r.companyId === activeFilter.companyId)
        : stats.topFactors;
    return computeFactorFilterCounts(base);
  }, [stats.topFactors, activeFilter.companyId]);

  const filteredTopFactors = useMemo(
    () =>
      stats.topFactors.filter((row) =>
        matchesFactorFilter(row, activeFilter, row.companyName)
      ),
    [stats.topFactors, activeFilter]
  );

  const sortedTopFactors = useMemo(
    () => sortFactorRows(filteredTopFactors, factorSort),
    [filteredTopFactors, factorSort]
  );

  const selectedCompanyName = useMemo(() => {
    if (activeFilter.companyId === 'all') return undefined;
    return companies.find((c) => c.id === activeFilter.companyId)?.name;
  }, [activeFilter.companyId, companies]);

  const handleToggleStatus = (status: FactorStatus) => {
    setActiveFilter({
      ...activeFilter,
      status: toggleStatusFilter(activeFilter.status, status),
    });
  };

  const handleToggleBalance = (balanceState: FactorBalanceState) => {
    setActiveFilter({
      ...activeFilter,
      balanceState: toggleBalanceFilter(activeFilter.balanceState, balanceState),
    });
  };

  const handleToggleCompany = (companyId: string) => {
    setActiveFilter({
      ...activeFilter,
      companyId: toggleCompanyFilter(activeFilter.companyId, companyId),
    });
  };

  const BackArrow = isFa ? ArrowRight : ArrowLeft;
  const RowChevron = isFa ? ChevronLeft : ChevronRight;
  const fmtDate = (iso: string) => `${formatDateJalali(iso)} · ${formatDateGregorian(iso)}`;

  const scopeText = (target: StatsScope) => {
    if (target === 'all') {
      return {
        tabLabel: tr('همه بخش‌ها', 'All Departments'),
        heroLabel: tr('هر دو بخش', 'Both Departments'),
        emptyDescription: tr(
          'هنوز فاکتوری در هیچ‌کدام از بخش‌ها ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار خرید، بدهی‌ها و روند دوره‌ای اینجا نمایش داده می‌شود.',
          'No factors recorded yet in either department. Add factors or load sample data to inspect purchases, balances, and trends.'
        ),
      };
    }
    if (target === 'medicine') {
      return {
        tabLabel: getDepartmentMeta('medicine', lang).shortName,
        heroLabel: tr('بخش دارو', 'Medicine Dept'),
        emptyDescription: tr(
          'هنوز فاکتوری در بخش دارو و محصولات دارویی ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار این بخش اینجا نمایش داده می‌شود.',
          'No factors recorded yet under Medicine & Pharmaceuticals. Add factors or load sample data to see department analytics.'
        ),
      };
    }
    return {
      tabLabel: getDepartmentMeta('cosmetics', lang).shortName,
      heroLabel: tr('بخش آرایشی و بهداشتی', 'Cosmetics Dept'),
      emptyDescription: tr(
        'هنوز فاکتوری در بخش آرایشی، بهداشتی و مراقبت شخصی ثبت نشده است. با ثبت فاکتور یا بارگذاری داده‌های نمونه، آمار این بخش اینجا نمایش داده می‌شود.',
        'No factors recorded yet under Cosmetics & Personal Care. Add factors or load sample data to see department analytics.'
      ),
    };
  };

  const handlePeriodChange = (next: AnalyticsPeriod) => {
    setActiveUi({ ...activeUi, period: next, selectedKeys: [] });
  };

  const handleToggleKey = (key: string) => {
    setActiveUi({
      ...activeUi,
      selectedKeys: selectedKeys.includes(key)
        ? selectedKeys.filter((item) => item !== key)
        : [...selectedKeys, key],
    });
  };

  const styleMeta = SCOPE_STYLES[scope];
  const copyMeta = scopeText(scope);
  const ScopeIcon = styleMeta.icon;

  const summary = stats.activeBucketSummary;
  const hasSelection = summary.selectedBuckets.length > 0;
  const summaryHeading = hasSelection
    ? summary.selectedBuckets.length === 1
      ? summary.selectedBuckets[0].label
      : tr(
          `${formatNumber(summary.selectedBuckets.length)} بازه انتخاب‌شده`,
          `${summary.selectedBuckets.length} Selected Periods`
        )
    : `${tr('نمای کلی دوره', 'Overall Period')} · ${stats.rangeLabel}`;

  const largest = stats.largestFactor;
  const scopedDepartment = scope === 'all' ? null : scope;
  const avgBucketLabel =
    stats.granularity === 'day'
      ? tr('میانگین خرید روزانه', 'Daily Average')
      : stats.granularity === 'week'
        ? tr('میانگین خرید هفتگی', 'Weekly Average')
        : tr('میانگین خرید ماهانه', 'Monthly Average');

  const visibleSuppliers = showAllSuppliers
    ? stats.topSuppliers
    : stats.topSuppliers.slice(0, 5);
  const visibleDebtors = showAllDebtors ? stats.debtors : stats.debtors.slice(0, 5);
  const visibleFactors = showAllFactors ? sortedTopFactors : sortedTopFactors.slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
      {/* Heading Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت', 'Back')}
            title={tr('بازگشت', 'Back')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-slate-800">
              <ChartColumn className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
                {tr('آمار و تحلیل', 'Analytics & Reports')}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                {tr(
                  'نمای کلی خرید، پرداخت‌ها، بدهی‌ها و روند تعاملی در طول زمان',
                  'Interactive overview of purchases, settlements, balances, and multi-period trends'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Scope Tabs */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={tr('فیلتر بخش آمار', 'Analytics department scope')}
          className="flex w-full rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:w-auto"
        >
          {SCOPE_ORDER.map((item) => {
            const itemStyle = SCOPE_STYLES[item];
            const Icon = itemStyle.icon;
            const active = scope === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onScopeChange(item);
                  setActiveUi({ ...activeUi, selectedKeys: [] });
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap sm:flex-none sm:px-4 sm:text-sm ${
                  active
                    ? itemStyle.tabActive
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{scopeText(item).tabLabel}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'همه مبالغ به تومان است و معادل ریالی زیر هر مبلغ نمایش داده می‌شود.',
            'All figures shown in Toman with Rial equivalents underneath (1 Toman = 10 Rial).'
          )}
        </p>
      </div>

      {!hasAnyFactorsInScope ? (
        /* Empty store/department state */
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <ChartColumn className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
            {tr('هنوز داده‌ای برای تحلیل وجود ندارد', 'No data available for analytics yet')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
            {copyMeta.emptyDescription}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {tr('بارگذاری داده‌های نمونه داروخانه', 'Load Sample Drugstore Data')}
            </button>
            {scope !== 'all' && (
              <button
                type="button"
                onClick={() => onScopeChange('all')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('مشاهده آمار هر دو بخش', 'View All Departments')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Global Timeframe Controls */}
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {tr('بازه زمانی گزارش:', 'Report Timeframe:')}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {getAnalyticsPeriodLabel(period, lang)} · {stats.rangeLabel}
              </span>
            </div>
            <PeriodSelector
              period={period}
              customRange={customRange}
              onPeriodChange={handlePeriodChange}
              onCustomRangeChange={(next) => {
                setActiveUi({ ...activeUi, customRange: next, selectedKeys: [] });
              }}
            />
          </div>

          {/* Hero */}
          <section
            aria-label={tr('خلاصه آمار', 'Summary totals')}
            className={`mt-4 overflow-hidden rounded-2xl border border-transparent bg-gradient-to-bl ${styleMeta.heroBg} p-5 text-white shadow-sm dark:border-slate-800 sm:p-6`}
          >
            <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <ScopeIcon className="h-3.5 w-3.5" />
                    {tr(`مجموع خرید در ${copyMeta.heroLabel}`, `Total Billed (${copyMeta.heroLabel})`)}
                  </span>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white/90">
                    {hasSelection
                      ? tr(
                          `فیلتر: ${formatNumber(summary.selectedBuckets.length)} ستون`,
                          `Filtered: ${summary.selectedBuckets.length} selected`
                        )
                      : getAnalyticsPeriodLabel(period, lang)}
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                    {formatNumber(stats.factorCount)}{' '}
                    {tr('فاکتور', stats.factorCount === 1 ? 'factor' : 'factors')} ·{' '}
                    {formatNumber(stats.activeCompanyCount)}{' '}
                    {tr('تأمین‌کننده', stats.activeCompanyCount === 1 ? 'supplier' : 'suppliers')}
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
                  <span>{tr('پیشرفت تسویه', 'Settlement Progress')}</span>
                  <span className="font-semibold text-white">
                    {formatPercentWhole(stats.paidPct)} {tr('پرداخت‌شده', 'paid')}
                  </span>
                </div>
                <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-emerald-400"
                    style={{ width: `${Math.min(100, Math.max(0, stats.paidPct))}%` }}
                    title={`${tr('پرداخت‌شده:', 'Paid:')} ${formatToman(stats.totalPaid)}`}
                  />
                  <div
                    className="h-full bg-rose-400/80"
                    style={{ width: `${Math.min(100, Math.max(0, stats.remainingPct))}%` }}
                    title={`${tr('باقیمانده:', 'Remaining:')} ${formatToman(stats.totalRemaining)}`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-white/65">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {tr('پرداخت‌شده', 'Paid')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400/80" />
                    {tr('باقیمانده', 'Remaining')}
                  </span>
                  {!hasSelection && stats.momChangePct !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-medium text-white/85">
                      {stats.momChangePct >= 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {stats.momChangePct === 0
                        ? tr('بدون تغییر نسبت به بازه قبل', 'No change vs previous interval')
                        : tr(
                            `${formatPercentWhole(Math.abs(stats.momChangePct))} ${
                              stats.momChangePct > 0 ? 'رشد' : 'کاهش'
                            } نسبت به بازه قبل`,
                            `${formatPercentWhole(Math.abs(stats.momChangePct))} ${
                              stats.momChangePct > 0 ? 'up' : 'down'
                            } vs previous interval`
                          )}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
                <HeroStat
                  icon={<Wallet className="h-3.5 w-3.5" />}
                  label={tr('پرداخت‌شده', 'Total Paid')}
                  hint={tr(
                    `${formatPercentWhole(stats.paidPct)} از کل خرید`,
                    `${formatPercentWhole(stats.paidPct)} of total billed`
                  )}
                >
                  <Money
                    amount={stats.totalPaid}
                    className="text-sm font-bold text-emerald-200 sm:text-base"
                    rialClassName="text-emerald-200/50"
                  />
                </HeroStat>
                <HeroStat
                  icon={<CircleAlert className="h-3.5 w-3.5" />}
                  label={tr('بدهی ما', 'We Owe')}
                  hint={
                    stats.indebtedCompanies > 0
                      ? tr(
                          `${formatNumber(stats.indebtedCompanies)} تأمین‌کننده طلبکار`,
                          `${formatNumber(stats.indebtedCompanies)} open ${stats.indebtedCompanies === 1 ? 'supplier' : 'suppliers'}`
                        )
                      : tr('بدون بدهی باز', 'No open balance')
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
                  label={tr('میانگین هر فاکتور', 'Avg Factor')}
                  hint={tr(
                    `از ${formatNumber(stats.factorCount)} فاکتور`,
                    `Across ${formatNumber(stats.factorCount)} ${stats.factorCount === 1 ? 'factor' : 'factors'}`
                  )}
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
              tint="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
              title={avgBucketLabel}
              sub={tr(
                `بر اساس ${formatNumber(stats.monthsCount)} ستون در ${getAnalyticsPeriodLabel(period, lang)}`,
                `Across ${stats.monthsCount} intervals in ${getAnalyticsPeriodLabel(period, lang)}`
              )}
            >
              <Money amount={stats.avgMonthly} className="text-base font-bold text-slate-900 dark:text-slate-100" />
            </KpiCard>
            <KpiCard
              icon={CircleCheck}
              tint="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              title={tr('وضعیت تسویه تأمین‌کنندگان', 'Supplier Settlement')}
              sub={
                stats.indebtedCompanies > 0
                  ? tr(
                      `${formatNumber(stats.indebtedCompanies)} تأمین‌کننده بدهی باز دارند`,
                      `${formatNumber(stats.indebtedCompanies)} suppliers have open balances`
                    )
                  : tr('همه تأمین‌کنندگان تسویه شده‌اند', 'All suppliers settled')
              }
            >
              <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(stats.settledCompanies)} {tr('از', 'of')}{' '}
                {formatNumber(stats.activeCompanyCount)}{' '}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr('تأمین‌کننده تسویه‌شده', 'settled')}
                </span>
              </div>
            </KpiCard>
            <KpiCard
              icon={Trophy}
              tint="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              title={tr('بزرگ‌ترین فاکتور', 'Largest Factor')}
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
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              />
            </KpiCard>
            <KpiCard
              icon={Clock}
              tint="bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
              title={tr('آخرین خرید', 'Latest Purchase')}
              sub={
                stats.firstFactorDate
                  ? `${tr('اولین خرید:', 'First purchase:')} ${fmtDate(stats.firstFactorDate)}`
                  : undefined
              }
            >
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {stats.lastFactorDate ? fmtDate(stats.lastFactorDate) : '—'}
              </div>
              {isFa && stats.lastFactorDate && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatDateGregorian(stats.lastFactorDate)}
                </div>
              )}
            </KpiCard>
          </div>

          {/* Trend + Mix */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              icon={<ChartColumn className="h-4 w-4" />}
              title={tr('روند خرید و تحلیل جزئیات', 'Purchasing Trend & Breakdown')}
              subtitle={tr(
                `${getAnalyticsPeriodLabel(period, lang)} · ${stats.rangeLabel}`,
                `${getAnalyticsPeriodLabel(period, lang)} · ${stats.rangeLabel}`
              )}
            >
              <MonthlyBarChart
                series={stats.monthlySeries}
                selectedKeys={selectedKeys}
                onToggleKey={handleToggleKey}
                onClearSelection={() => setActiveUi({ ...activeUi, selectedKeys: [] })}
                accent={scope === 'medicine' ? 'teal' : scope === 'cosmetics' ? 'rose' : 'indigo'}
                split={scope === 'all'}
              />

              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {summaryHeading}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatNumber(summary.factorCount)}{' '}
                    {tr('فاکتور', summary.factorCount === 1 ? 'factor' : 'factors')}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-4">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('جمع خرید', 'Total Billed')}
                    </div>
                    <div className="mt-0.5">
                      <Money
                        amount={summary.totalBilled}
                        className="text-sm font-bold text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('پرداخت‌شده', 'Paid')}</div>
                    <div className="mt-0.5">
                      <Money
                        amount={summary.totalPaid}
                        className="text-sm font-bold text-emerald-700 dark:text-emerald-400"
                        rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('باقیمانده', 'Remaining')}
                    </div>
                    <div className="mt-0.5">
                      <Money
                        amount={summary.totalRemaining}
                        className={`text-sm font-bold ${
                          summary.totalRemaining > 0
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                        rialClassName={
                          summary.totalRemaining > 0
                            ? 'text-red-400 dark:text-red-400/80'
                            : 'text-emerald-600/70 dark:text-emerald-400/75'
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {scope === 'all'
                        ? tr('ترکیب خرید', 'Department Mix')
                        : tr('سهم از این دوره', 'Share of Period')}
                    </div>
                    {scope === 'all' ? (
                      <div className="mt-1 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <span className="h-2 w-2 rounded-full bg-teal-600" />
                            {getDepartmentMeta('medicine', lang).shortName}
                          </span>
                          <span className="font-semibold text-slate-800 tabular-nums dark:text-slate-100">
                            {formatToman(summary.medicineBilled)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <span className="h-2 w-2 rounded-full bg-rose-500" />
                            {getDepartmentMeta('cosmetics', lang).shortName}
                          </span>
                          <span className="font-semibold text-slate-800 tabular-nums dark:text-slate-100">
                            {formatToman(summary.cosmeticsBilled)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {formatPercentWhole(summary.sharePct)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Drill-down factors */}
                <div className="mt-4 border-t border-slate-200/70 pt-3 dark:border-slate-700">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {hasSelection
                        ? tr('فاکتورهای بازه انتخاب‌شده', 'Factors in Selected Period(s)')
                        : tr('فاکتورهای این بازه', 'Factors in This Period')}
                    </h3>
                    {stats.topFactors.length > 0 && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr(
                          'برای دیدن شرح کامل و تسویه روی فاکتور کلیک کنید',
                          'Click any factor for full items & settlements'
                        )}
                      </span>
                    )}
                  </div>
                  <MonthFactorList
                    rows={filteredTopFactors}
                    showCompany
                    showDepartment={scope === 'all'}
                    sortMode={drilldownSort}
                    onSortModeChange={(next) => setActiveUi({ ...activeUi, drilldownSort: next })}
                    onSelectFactor={(factorId) => onSelectFactor(factorId)}
                    onEditFactor={onEditFactor}
                    onSelectSettlements={(factorId) => onSelectFactor(factorId)}
                    activeStatus={activeFilter.status}
                    activeBalanceState={activeFilter.balanceState}
                    activeCompanyId={activeFilter.companyId}
                    onClickStatus={handleToggleStatus}
                    onClickBalanceState={handleToggleBalance}
                    onClickCompany={handleToggleCompany}
                  />
                </div>
              </div>
            </Panel>

            <Panel
              icon={<ChartPie className="h-4 w-4" />}
              title={tr('ترکیب خرید و وضعیت فاکتورها', 'Mix & Factor Status')}
              subtitle={
                scope === 'all'
                  ? tr('سهم هر بخش از خرید و وضعیت تسویه فاکتورها', 'Department share and settlement statuses')
                  : tr('وضعیت تسویه فاکتورهای این بخش', 'Settlement status breakdown for this department')
              }
            >
              {scope === 'all' && (
                <>
                  <div className="space-y-3">
                    {stats.departmentBreakdown.map((dept) => {
                      const DeptIcon = dept.department === 'medicine' ? Pill : Sparkles;
                      const isMedDept = dept.department === 'medicine';
                      return (
                        <button
                          key={dept.department}
                          type="button"
                          onClick={() => {
                            onScopeChange(dept.department);
                            setActiveUi({ ...activeUi, selectedKeys: [] });
                          }}
                          title={tr(
                            `کلیک برای فیلتر آمار فقط برای بخش ${dept.shortName}`,
                            `Click to filter analytics to ${dept.shortName}`
                          )}
                          className={`group block w-full cursor-pointer rounded-xl border p-2.5 text-start transition-colors ${
                            isMedDept
                              ? 'border-transparent hover:border-teal-300 hover:bg-teal-50/50 dark:hover:border-teal-700 dark:hover:bg-teal-950/35'
                              : 'border-transparent hover:border-rose-300 hover:bg-rose-50/50 dark:hover:border-rose-700 dark:hover:bg-rose-950/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-md text-white transition-transform group-hover:scale-105 ${
                                  isMedDept ? 'bg-teal-700' : 'bg-rose-600'
                                }`}
                              >
                                <DeptIcon className="h-3.5 w-3.5" />
                              </span>
                              <span className={isMedDept ? 'group-hover:text-teal-700 dark:group-hover:text-teal-300' : 'group-hover:text-rose-700 dark:group-hover:text-rose-300'}>
                                {dept.shortName}
                              </span>
                            </span>
                            <span className="flex items-center gap-1 text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                              {formatPercentWhole(dept.sharePct)}
                              <RowChevron className="h-3.5 w-3.5 text-slate-400 opacity-60 transition-opacity group-hover:opacity-100" />
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <Money amount={dept.totalBilled} className="text-xs font-bold text-slate-800 dark:text-slate-100" />
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full ${
                                isMedDept ? 'bg-teal-600' : 'bg-rose-500'
                              }`}
                              style={{ width: barWidth(dept.sharePct, 2) }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-[10px] text-slate-500 dark:text-slate-400">
                            <span>
                              {formatNumber(dept.factorCount)}{' '}
                              {tr('فاکتور', dept.factorCount === 1 ? 'factor' : 'factors')} ·{' '}
                              {formatNumber(dept.companyCount)}{' '}
                              {tr('شرکت', dept.companyCount === 1 ? 'company' : 'companies')}
                            </span>
                            <span>
                              {formatPercentWhole(dept.paidPct)} {tr('پرداخت‌شده', 'paid')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="my-4 border-t border-slate-100 dark:border-slate-800" />
                </>
              )}

              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {tr('وضعیت فاکتورها', 'Factor Statuses')}
                </h3>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {tr('بر اساس مبلغ فاکتور', 'By invoice value')}
                </span>
              </div>
              <ShareBar
                segments={stats.statusBreakdown.map((status) => ({
                  value: status.amount,
                  barClass: STATUS_BAR_COLORS[status.status],
                  label: `${status.label}: ${formatToman(status.amount)}`,
                }))}
              />
              <div className="mt-3 space-y-2">
                {stats.statusBreakdown.map((status) => {
                  const selected = activeFilter.status === status.status;
                  return (
                    <button
                      key={status.status}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleToggleStatus(status.status)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-start transition-colors ${
                        selected
                          ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/40 dark:border-teal-500 dark:bg-teal-950/40'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT_COLORS[status.status]}`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {status.label}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {formatNumber(status.count)}{' '}
                            {tr('فاکتور', status.count === 1 ? 'factor' : 'factors')} ·{' '}
                            {formatPercentWhole(status.sharePct)}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        <Money amount={status.amount} className="text-xs font-bold text-slate-800 dark:text-slate-100" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </Panel>
          </div>

          {/* Top Suppliers + Debt */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              icon={<Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
              title={tr('بیشترین خرید از کدام تأمین‌کننده؟', 'Top Suppliers by Volume')}
              subtitle={
                scope === 'all'
                  ? tr('مجموع خرید از هر شرکت در این بازه', 'Total purchases per supplier in active view')
                  : tr(
                      `مجموع خرید در بخش ${getDepartmentMeta(scopedDepartment ?? 'medicine', lang).shortName}`,
                      `Total purchases in ${getDepartmentMeta(scopedDepartment ?? 'medicine', lang).shortName}`
                    )
              }
            >
              {stats.topSuppliers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                  {tr('در این بازه فاکتوری ثبت نشده است.', 'No factors recorded in this period.')}
                </div>
              ) : (
                <>
                  <SupplierRankList
                    rows={visibleSuppliers}
                    mode="volume"
                    showDepartment={scope === 'all'}
                    onSelectCompany={onSelectCompany}
                  />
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
              icon={<HandCoins className="h-4 w-4 text-red-600 dark:text-red-400" />}
              title={tr('بیشترین بدهی به کدام شرکت‌هاست؟', 'Highest Open Payables')}
              subtitle={tr(
                'شرکت‌هایی که در این بازه مانده بدهی پرداخت‌نشده دارند',
                'Suppliers with open unpaid balances in the selected period'
              )}
            >
              {stats.debtors.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-8 text-center dark:border-emerald-800/70 dark:bg-emerald-950/35">
                  <CircleCheck className="h-8 w-8 text-emerald-500 dark:text-emerald-400" />
                  <p className="mt-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    {tr('همه بدهی‌های این بازه تسویه شده است', 'All balances in this view are settled!')}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-300/80">
                    {tr('در این نما بدهی بازی وجود ندارد.', 'No open supplier payables in this period.')}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50/70 px-3 py-2 text-[11px] text-red-800 dark:bg-red-950/45 dark:text-red-300">
                    <span>
                      {tr(
                        `مجموع بدهی باز به ${formatNumber(stats.debtors.length)} شرکت:`,
                        `Total owed across ${stats.debtors.length} ${stats.debtors.length === 1 ? 'company' : 'companies'}:`
                      )}
                    </span>
                    <span className="font-bold tabular-nums">{formatToman(stats.weOweRemaining)}</span>
                  </div>
                  <SupplierRankList
                    rows={visibleDebtors}
                    mode="debt"
                    showDepartment={scope === 'all'}
                    onSelectCompany={onSelectCompany}
                  />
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
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {tr('مطالبات (آن‌ها به ما بدهکارند)', 'Receivables (They Owe Us)')}
                    </h3>
                    <Money
                      amount={stats.theyOweRemaining}
                      className="text-xs font-bold text-indigo-700 dark:text-indigo-400"
                      rialClassName="text-indigo-400 dark:text-indigo-400/75"
                    />
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {stats.creditors.map((row) => (
                      <button
                        key={row.companyId}
                        type="button"
                        onClick={() => onSelectCompany(row.department, row.companyId)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-start text-xs transition-colors hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800"
                      >
                        <CompanyTagButton
                          companyId={row.companyId}
                          companyName={row.name}
                          department={row.department}
                        />
                        <Money
                          amount={row.theyOweRemaining}
                          className="shrink-0 text-xs font-bold text-indigo-700 dark:text-indigo-400"
                          rialClassName="text-indigo-400 dark:text-indigo-400/75"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>

          {/* Interactive Payment Methods + Sortable Clickable Factors */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              icon={<Wallet className="h-4 w-4" />}
              title={tr('روش‌های پرداخت و تسویه‌ها', 'Payment Methods & Settlements')}
              subtitle={tr(
                'روی هر روش کلیک کنید تا پرداخت‌ها نمایش داده شوند و به تسویه فاکتور بروید',
                'Click a method to inspect payments and jump straight to factor settlements'
              )}
            >
              <InteractivePaymentMethods
                methods={stats.paymentMethods}
                paymentCount={stats.paymentCount}
                paymentTotal={stats.paymentTotal}
                showCompany
                emptyText={tr('در این بازه پرداختی ثبت نشده است.', 'No payments recorded in this period.')}
                onSelectPayment={(item) => onSelectFactor(item.factorId, item.id)}
              />
            </Panel>

            <Panel
              icon={<ReceiptText className="h-4 w-4" />}
              title={tr('بزرگ‌ترین و تازه‌ترین فاکتورها', 'Factors Ranking & Timeline')}
              subtitle={tr(
                'مرتب‌سازی بر اساس مبلغ یا تاریخ · برای جزئیات و تسویه کلیک کنید',
                'Sort by amount or date · Click any factor for full items & settlements'
              )}
              action={
                <FactorSortControl
                  value={factorSort}
                  onChange={(nextSort) => setActiveUi({ ...activeUi, factorSort: nextSort })}
                />
              }
            >
              <div className="mb-3">
                <FactorFilterBar
                  state={activeFilter}
                  counts={filterCounts}
                  filteredCount={filteredTopFactors.length}
                  totalCount={stats.topFactors.length}
                  selectedCompanyName={selectedCompanyName}
                  department={scopedDepartment ?? undefined}
                  compact
                  onChange={setActiveFilter}
                  onOpenCompany={
                    selectedCompanyName && activeFilter.companyId !== 'all'
                      ? (companyId) => {
                          const match = companies.find((c) => c.id === companyId);
                          if (match) onSelectCompany(match.department, match.id);
                        }
                      : undefined
                  }
                />
              </div>

              {visibleFactors.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                  {hasActiveFactorFilters(activeFilter)
                    ? tr('فاکتوری با این فیلترها در این بازه پیدا نشد.', 'No factors match the active filters in this period.')
                    : tr('در این بازه فاکتوری ثبت نشده است.', 'No factors recorded in this period.')}
                </div>
              ) : (
                <>
                  <div className="-mx-1 space-y-1">
                    {visibleFactors.map((factor, index) => {
                      const hasNotes = Boolean(factor.notes.trim());
                      return (
                      <div
                        key={factor.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectFactor(factor.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectFactor(factor.id);
                          }
                        }}
                        className={`group flex w-full cursor-pointer items-start gap-3 rounded-xl border px-2.5 py-2.5 text-start transition-colors ${
                          hasNotes
                            ? NOTED_CARD_CLASS
                            : 'border-transparent hover:border-teal-300 hover:bg-slate-50 dark:hover:border-teal-800 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <RankBadge rank={index + 1} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="text-sm font-extrabold text-slate-900 tabular-nums group-hover:text-teal-700 dark:text-slate-50 dark:group-hover:text-teal-400">
                                {factor.factorNumber || `#${formatNumber(factor.serialNumber)}`}
                              </span>
                              <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                                #{formatNumber(factor.serialNumber)}
                              </span>
                              <CompanyTagButton
                                companyId={factor.companyId}
                                companyName={factor.companyName}
                                department={factor.department}
                                active={activeFilter.companyId === factor.companyId}
                                onClick={handleToggleCompany}
                              />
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
                              <HasNoteBadge
                                active={activeFilter.hasNotesOnly}
                                onClick={() =>
                                  setActiveFilter({
                                    ...activeFilter,
                                    hasNotesOnly: !activeFilter.hasNotesOnly,
                                  })
                                }
                              />
                              <span className="truncate">{factor.notes}</span>
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {scope === 'all' && (
                              <DepartmentTagButton
                                department={factor.department}
                                onClick={(dept) => {
                                  onScopeChange(dept);
                                  setActiveUi({ ...activeUi, selectedKeys: [] });
                                }}
                              />
                            )}
                            <span>{formatDateJalali(factor.date)}</span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span>{formatDateGregorian(factor.date)}</span>
                            <FilterableStatusPill
                              status={factor.status}
                              active={activeFilter.status === factor.status}
                              onClick={handleToggleStatus}
                              className="text-[10px]"
                            />
                            <FilterableBalancePill
                              factor={factor}
                              active={activeFilter.balanceState === getFactorBalanceState(factor)}
                              onClick={handleToggleBalance}
                              className="rounded-full text-[10px]"
                            />
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-indigo-500/80"
                                style={{ width: barWidth(factor.sharePct) }}
                              />
                            </div>
                            <span className="shrink-0 text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                              {formatPercentWhole(factor.sharePct)}{' '}
                              {tr('از کل دوره', 'of period')}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>
                              {tr('پرداخت‌شده:', 'Paid:')}{' '}
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatToman(factor.paidAmount)}
                              </span>
                              {factor.remainingAmount > 0 && (
                                <span className="ms-2">
                                  {tr('مانده:', 'Remaining:')}{' '}
                                  <span className="font-semibold text-red-700 dark:text-red-400">
                                    {formatToman(factor.remainingAmount)}
                                  </span>
                                </span>
                              )}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditFactor(factor.id);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                                title={tr('ویرایش فاکتور', 'Edit factor')}
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                {tr('ویرایش', 'Edit')}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectFactor(factor.id);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                              >
                                <Wallet className="h-2.5 w-2.5" />
                                {tr(
                                  `تسویه‌ها (${formatNumber(factor.paymentCount)})`,
                                  `Settlements (${factor.paymentCount})`
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                        <RowChevron className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-teal-600 dark:text-slate-600 dark:group-hover:text-teal-400" />
                      </div>
                      );
                    })}
                  </div>
                  {sortedTopFactors.length > 5 && (
                    <ShowMoreButton
                      expanded={showAllFactors}
                      total={sortedTopFactors.length}
                      onToggle={() => setShowAllFactors((prev) => !prev)}
                    />
                  )}
                </>
              )}
            </Panel>
          </div>

          <p className="mt-5 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
            {tr(
              'آمار بر اساس فاکتورها و پرداخت‌های ثبت‌شده محاسبه می‌شود · همه مبالغ به تومان است (۱ تومان = ۱۰ ریال)',
              'Analytics are calculated from recorded factors and settlements · All values stored in Toman (1 Toman = 10 Rial)'
            )}
          </p>
        </>
      )}
    </div>
  );
}
