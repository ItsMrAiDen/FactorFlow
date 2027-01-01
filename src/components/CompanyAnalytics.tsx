import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChartColumn,
  ChartPie,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Package,
  Pencil,
  ReceiptText,
  StickyNote,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  type AnalyticsPeriod,
  type CompanyComputed,
  type FactorBalanceState,
  type FactorComputed,
  type FactorStatus,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import {
  computeFactorFilterCounts,
  defaultFactorFilterState,
  hasActiveFactorFilters,
  matchesFactorFilter,
  toggleBalanceFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from '../lib/factorFilters';
import {
  computeCompanyAnalytics,
  defaultAnalyticsUiState,
  getAnalyticsPeriodLabel,
  sortFactorRows,
  type AnalyticsUiState,
} from '../lib/analytics';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatPercentWhole,
  formatToman,
} from '../lib/format';
import { useLang } from '../lib/i18n';
import { Money } from './Money';
import { MonthFactorList } from './MonthFactorList';
import {
  FactorFilterBar,
  FilterableBalancePill,
  FilterableStatusPill,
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

interface CompanyAnalyticsProps {
  company: CompanyComputed;
  factors: FactorComputed[];
  uiState?: AnalyticsUiState;
  onUiStateChange?: (next: AnalyticsUiState) => void;
  onSelectFactor?: (factorId: string, paymentId?: string) => void;
  onEditFactor?: (factorId: string) => void;
}

/** Per-company analytics tab: multi-period trend, multi-bar filtering, settlement & payment mix, sortable factor list. */
export function CompanyAnalytics({
  company,
  factors,
  uiState,
  onUiStateChange,
  onSelectFactor,
  onEditFactor,
}: CompanyAnalyticsProps) {
  const { lang, isFa, tr } = useLang();
  const [localUi, setLocalUi] = useState<AnalyticsUiState>(() => defaultAnalyticsUiState());
  const activeUi = uiState ?? localUi;
  const setActiveUi = onUiStateChange ?? setLocalUi;
  const [filterState, setFilterState] = useState<FactorFilterState>(() =>
    defaultFactorFilterState()
  );
  const { period, customRange, selectedKeys, factorSort, drilldownSort } = activeUi;
  const [showAllFactors, setShowAllFactors] = useState(false);

  const analytics = useMemo(
    () =>
      computeCompanyAnalytics(company, factors, {
        period,
        customRange,
        selectedKeys,
        lang,
      }),
    [company, factors, period, customRange, selectedKeys, lang]
  );

  const filterCounts = useMemo(
    () => computeFactorFilterCounts(analytics.topFactors),
    [analytics.topFactors]
  );

  const filteredTopFactors = useMemo(
    () =>
      analytics.topFactors.filter((row) =>
        matchesFactorFilter(row, filterState, company.name)
      ),
    [analytics.topFactors, filterState, company.name]
  );

  const sortedTopFactors = useMemo(
    () => sortFactorRows(filteredTopFactors, factorSort),
    [filteredTopFactors, factorSort]
  );

  const handleToggleStatus = (status: FactorStatus) => {
    setFilterState((prev) => ({
      ...prev,
      status: toggleStatusFilter(prev.status, status),
    }));
  };

  const handleToggleBalance = (balanceState: FactorBalanceState) => {
    setFilterState((prev) => ({
      ...prev,
      balanceState: toggleBalanceFilter(prev.balanceState, balanceState),
    }));
  };

  const isMed = company.department === 'medicine';
  const RowChevron = isFa ? ChevronLeft : ChevronRight;

  if (factors.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
        <ChartColumn className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
        <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
          {tr(
            'هنوز فاکتوری برای تحلیل این شرکت ثبت نشده است',
            'No factors recorded for this company yet'
          )}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {tr(
            'بعد از افزودن فاکتور، خلاصه خرید، روند دوره‌ای و وضعیت تسویه اینجا نمایش داده می‌شود.',
            'Purchase summaries, period trends, and settlement breakdowns will appear after adding factors.'
          )}
        </p>
      </div>
    );
  }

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

  const summary = analytics.activeBucketSummary;
  const hasSelection = summary.selectedBuckets.length > 0;
  const summaryHeading = hasSelection
    ? summary.selectedBuckets.length === 1
      ? summary.selectedBuckets[0].label
      : tr(
          `${formatNumber(summary.selectedBuckets.length)} بازه انتخاب‌شده`,
          `${summary.selectedBuckets.length} Selected Periods`
        )
    : `${tr('نمای کلی دوره', 'Overall Period')} · ${analytics.rangeLabel}`;

  const largest = analytics.largestFactor;
  const visibleFactors = showAllFactors ? sortedTopFactors : sortedTopFactors.slice(0, 5);
  const fmtDate = (iso: string) => (isFa ? formatDateJalali(iso) : formatDateGregorian(iso));
  const avgBucketLabel =
    analytics.granularity === 'day'
      ? tr('میانگین روزانه', 'Daily Average')
      : analytics.granularity === 'week'
        ? tr('میانگین هفتگی', 'Weekly Average')
        : tr('میانگین ماهانه', 'Monthly Average');

  return (
    <div className="mt-4 space-y-4">
      {/* Interactive Period Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {tr('بازه زمانی تحلیل:', 'Analytics Timeframe:')}
          </span>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {getAnalyticsPeriodLabel(period, lang)} · {analytics.rangeLabel}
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

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={ReceiptText}
          tint="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
          title={tr('میانگین هر فاکتور', 'Average Factor')}
          sub={tr(
            `از ${formatNumber(analytics.factorCount)} فاکتور در این نما`,
            `Across ${formatNumber(analytics.factorCount)} ${analytics.factorCount === 1 ? 'factor' : 'factors'} in view`
          )}
        >
          <Money amount={analytics.avgFactor} className="text-base font-bold text-slate-900 dark:text-slate-100" />
        </KpiCard>

        <KpiCard
          icon={Trophy}
          tint="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          title={tr('بزرگ‌ترین فاکتور', 'Largest Factor')}
          sub={
            largest
              ? `#${formatNumber(largest.serialNumber)}${
                  largest.factorNumber ? ` (${largest.factorNumber})` : ''
                } · ${fmtDate(largest.date)}`
              : '—'
          }
        >
          <Money
            amount={largest?.totalAmount ?? 0}
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          />
        </KpiCard>

        <KpiCard
          icon={CalendarDays}
          tint="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
          title={avgBucketLabel}
          sub={tr(
            `بر اساس ${formatNumber(analytics.monthsCount)} ستون در ${getAnalyticsPeriodLabel(period, lang)}`,
            `Across ${analytics.monthsCount} intervals in ${getAnalyticsPeriodLabel(period, lang)}`
          )}
        >
          <Money amount={analytics.avgMonthly} className="text-base font-bold text-slate-900 dark:text-slate-100" />
        </KpiCard>

        <KpiCard
          icon={Clock}
          tint="bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
          title={tr('آخرین خرید', 'Latest Factor')}
          sub={
            analytics.firstFactorDate
              ? `${tr('اولین خرید:', 'First purchase:')} ${fmtDate(analytics.firstFactorDate)}`
              : undefined
          }
        >
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {analytics.lastFactorDate ? fmtDate(analytics.lastFactorDate) : '—'}
          </div>
          {isFa && analytics.lastFactorDate && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatDateGregorian(analytics.lastFactorDate)}
            </div>
          )}
        </KpiCard>
      </div>

      {/* Period Trend + Drill-down */}
      <Panel
        icon={<ChartColumn className="h-4 w-4" />}
        title={tr('روند خرید و تحلیل بازه‌ای', 'Purchasing Trend & Breakdown')}
        subtitle={tr(
          `نمودار ${getAnalyticsPeriodLabel(period, lang)} برای ${company.name}`,
          `${getAnalyticsPeriodLabel(period, lang)} purchasing chart for ${company.name}`
        )}
      >
        <MonthlyBarChart
          series={analytics.monthlySeries}
          selectedKeys={selectedKeys}
          onToggleKey={handleToggleKey}
          onClearSelection={() => setActiveUi({ ...activeUi, selectedKeys: [] })}
          accent={isMed ? 'teal' : 'rose'}
        />

        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {summaryHeading}
              </span>
              {!hasSelection && analytics.momChangePct !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    analytics.momChangePct >= 0
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  }`}
                >
                  {analytics.momChangePct >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {analytics.momChangePct === 0
                    ? tr('بدون تغییر نسبت به بازه قبل', 'No change vs previous interval')
                    : tr(
                        `${formatPercentWhole(Math.abs(analytics.momChangePct))} ${
                          analytics.momChangePct > 0 ? 'رشد' : 'کاهش'
                        } نسبت به بازه قبل`,
                        `${formatPercentWhole(Math.abs(analytics.momChangePct))} ${
                          analytics.momChangePct > 0 ? 'increase' : 'decrease'
                        } vs previous interval`
                      )}
                </span>
              )}
            </div>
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
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('باقیمانده', 'Remaining')}</div>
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
                {hasSelection
                  ? tr('سهم از کل این دوره', 'Share of Period')
                  : tr('درصد تسویه', 'Settled Share')}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {hasSelection
                  ? formatPercentWhole(summary.sharePct)
                  : formatPercentWhole(analytics.paidPct)}
              </div>
            </div>
          </div>

          {/* Drill-down factor list */}
          <div className="mt-4 border-t border-slate-200/70 pt-3 dark:border-slate-700">
            <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              {hasSelection
                ? tr('فاکتورهای بازه انتخاب‌شده (برای جزئیات کامل کلیک کنید)', 'Factors in Selected Period(s) (click for details & settlements)')
                : tr(`همه فاکتورهای ${company.name} در این دوره`, `All ${company.name} Factors in This Period`)}
            </h3>
            <MonthFactorList
              rows={filteredTopFactors}
              sortMode={drilldownSort}
              onSortModeChange={(next) => setActiveUi({ ...activeUi, drilldownSort: next })}
              onSelectFactor={onSelectFactor ? (id) => onSelectFactor(id) : undefined}
              onEditFactor={onEditFactor}
              onSelectSettlements={
                onSelectFactor ? (id) => onSelectFactor(id) : undefined
              }
              activeStatus={filterState.status}
              activeBalanceState={filterState.balanceState}
              onClickStatus={handleToggleStatus}
              onClickBalanceState={handleToggleBalance}
            />
          </div>
        </div>
      </Panel>

      {/* Status + Interactive Payment Methods */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          icon={<ChartPie className="h-4 w-4" />}
          title={tr('وضعیت فاکتورها', 'Factor Statuses')}
          subtitle={tr(
            'تعداد و مبلغ فاکتورها به تفکیک وضعیت تسویه',
            'Count and value breakdown by settlement status'
          )}
        >
          <ShareBar
            segments={analytics.statusBreakdown.map((status) => ({
              value: status.amount,
              barClass: STATUS_BAR_COLORS[status.status],
              label: `${status.label}: ${formatToman(status.amount)}`,
            }))}
          />
          <div className="mt-3 space-y-2">
            {analytics.statusBreakdown.map((status) => {
              const selected = filterState.status === status.status;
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
                    <Money
                      amount={status.amount}
                      className="text-xs font-bold text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel
          icon={<Wallet className="h-4 w-4" />}
          title={tr('روش‌های پرداخت و تسویه‌ها', 'Payment Methods & Settlements')}
          subtitle={tr(
            `روی هر روش پرداخت کلیک کنید تا رسیدهای پرداخت باز شوند`,
            `Click any method to view individual payments and open factor settlements`
          )}
        >
          <InteractivePaymentMethods
            methods={analytics.paymentMethods}
            paymentCount={analytics.paymentCount}
            paymentTotal={analytics.paymentTotal}
            emptyText={tr(
              'در این بازه پرداختی برای فاکتورهای این شرکت ثبت نشده است.',
              'No payments recorded for this company in this period.'
            )}
            onSelectPayment={(item) => onSelectFactor?.(item.factorId, item.id)}
          />
        </Panel>
      </div>

      {/* Interactive & Sortable Factors Ranking (Picture 5) */}
      <Panel
        icon={<ReceiptText className="h-4 w-4" />}
        title={tr('فهرست و رتبه‌بندی فاکتورها', 'Factors Ranking & Timeline')}
        subtitle={tr(
          'مرتب‌سازی بر اساس مبلغ یا تاریخ · برای دیدن اقلام و تسویه کلیک کنید',
          'Sort by amount, date, or balance · Click any factor to view full details & payments'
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
            state={filterState}
            counts={filterCounts}
            filteredCount={filteredTopFactors.length}
            totalCount={analytics.topFactors.length}
            department={company.department}
            compact
            onChange={setFilterState}
          />
        </div>

        {visibleFactors.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
            {hasActiveFactorFilters(filterState)
              ? tr('فاکتوری با این فیلترها در این بازه پیدا نشد.', 'No factors match the active filters in this period.')
              : tr('فاکتوری در بازه انتخاب‌شده وجود ندارد.', 'No factors in the selected period.')}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleFactors.map((factor, index) => (
              <div
                key={factor.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectFactor?.(factor.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectFactor?.(factor.id);
                  }
                }}
                className="group cursor-pointer rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-start transition-colors hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <div className="flex items-start gap-3">
                  <RankBadge rank={index + 1} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-400">
                          #{formatNumber(factor.serialNumber)}
                        </span>
                        {factor.factorNumber && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {factor.factorNumber}
                          </span>
                        )}
                        <FilterableStatusPill
                          status={factor.status}
                          active={filterState.status === factor.status}
                          onClick={handleToggleStatus}
                          className="text-[10px]"
                        />
                        <FilterableBalancePill
                          factor={factor}
                          active={filterState.balanceState === getFactorBalanceState(factor)}
                          onClick={handleToggleBalance}
                          className="rounded-full text-[10px]"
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
                    {factor.notes && (
                      <p className="mt-0.5 line-clamp-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <StickyNote className="h-3 w-3 shrink-0 text-amber-500 dark:text-amber-400" />
                        <span className="truncate">{factor.notes}</span>
                      </p>
                    )}

                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {isFa ? (
                        <>
                          <span>{formatDateJalali(factor.date)}</span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                          <span>{formatDateGregorian(factor.date)}</span>
                        </>
                      ) : (
                        <span>{formatDateGregorian(factor.date)}</span>
                      )}
                    </div>

                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full ${isMed ? 'bg-teal-600' : 'bg-rose-500'}`}
                          style={{ width: barWidth(factor.sharePct) }}
                        />
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                        {formatPercentWhole(factor.sharePct)}{' '}
                        {tr('از خرید دوره', 'of period')}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>
                          {tr('پرداخت‌شده:', 'Paid:')}{' '}
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatToman(factor.paidAmount)}
                          </span>
                        </span>
                        {factor.remainingAmount > 0 && (
                          <span>
                            {tr('باقیمانده:', 'Remaining:')}{' '}
                            <span className="font-semibold text-red-700 dark:text-red-400">
                              {formatToman(factor.remainingAmount)}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onEditFactor && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditFactor(factor.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                            title={tr('ویرایش فاکتور', 'Edit factor')}
                          >
                            <Pencil className="h-2.5 w-2.5" />
                            {tr('ویرایش', 'Edit')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectFactor?.(factor.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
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
              </div>
            ))}
          </div>
        )}

        {sortedTopFactors.length > 5 && (
          <button
            type="button"
            onClick={() => setShowAllFactors((prev) => !prev)}
            className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {showAllFactors
              ? tr('نمایش کمتر', 'Show Less')
              : tr(
                  `نمایش همه (${formatNumber(sortedTopFactors.length)} مورد)`,
                  `Show All (${sortedTopFactors.length})`
                )}
            {showAllFactors ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </Panel>

      <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
        {tr(
          'آمار این شرکت بر اساس فاکتورها و پرداخت‌های ثبت‌شده محاسبه می‌شود · مبالغ به تومان است (۱ تومان = ۱۰ ریال)',
          'Analytics are computed from recorded factors and payments · 1 Toman = 10 Rial'
        )}
      </p>
    </div>
  );
}
