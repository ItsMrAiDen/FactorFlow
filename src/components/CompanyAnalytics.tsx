import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChartColumn,
  ChartPie,
  ChevronDown,
  ChevronUp,
  Clock,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  STATUS_LABELS,
  type CompanyComputed,
  type FactorComputed,
} from '../types';
import { computeCompanyAnalytics, factorRowsInMonth } from '../lib/analytics';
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

interface CompanyAnalyticsProps {
  company: CompanyComputed;
  factors: FactorComputed[];
}

/** Per-company analytics tab: totals, monthly trend, settlement & payment mix, factor ranking. */
export function CompanyAnalytics({ company, factors }: CompanyAnalyticsProps) {
  const [monthsCount, setMonthsCount] = useState<6 | 12>(6);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [showAllFactors, setShowAllFactors] = useState(false);

  const analytics = useMemo(
    () => computeCompanyAnalytics(company, factors, monthsCount),
    [company, factors, monthsCount]
  );

  const isMed = company.department === 'medicine';

  if (factors.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <ChartColumn className="mx-auto h-9 w-9 text-slate-300" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">
          هنوز فاکتوری برای تحلیل این شرکت ثبت نشده است
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          بعد از افزودن فاکتور، خلاصه خرید، روند ماهانه و وضعیت تسویه اینجا نمایش داده می‌شود.
        </p>
      </div>
    );
  }

  const latestWithData = [...analytics.monthlySeries].reverse().find((point) => point.factorCount > 0);
  const selectedMonth =
    analytics.monthlySeries.find((point) => point.key === selectedMonthKey) ??
    latestWithData ??
    analytics.monthlySeries[analytics.monthlySeries.length - 1];
  const latestMonthKey = analytics.monthlySeries[analytics.monthlySeries.length - 1]?.key;
  const hasTrend = analytics.monthlySeries.some(
    (point) => point.totalBilled > 0 || point.factorCount > 0
  );
  const selectedMonthFactors = selectedMonth
    ? factorRowsInMonth(analytics.topFactors, selectedMonth.key)
    : [];
  const selectedMonthSharePct =
    analytics.totalBilled > 0 && selectedMonth
      ? (selectedMonth.totalBilled / analytics.totalBilled) * 100
      : 0;

  const largest = analytics.largestFactor;
  const visibleFactors = showAllFactors
    ? analytics.topFactors
    : analytics.topFactors.slice(0, 5);

  return (
    <div className="mt-4 space-y-4">
      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={ReceiptText}
          tint="bg-sky-50 text-sky-700"
          title="میانگین هر فاکتور"
          sub={`از ${formatNumber(analytics.factorCount)} فاکتور ثبت‌شده`}
        >
          <Money amount={analytics.avgFactor} className="text-base font-bold text-slate-900" />
        </KpiCard>
        <KpiCard
          icon={Trophy}
          tint="bg-amber-50 text-amber-700"
          title="بزرگ‌ترین فاکتور"
          sub={
            largest
              ? `#${formatNumber(largest.serialNumber)}${
                  largest.factorNumber ? ` (${largest.factorNumber})` : ''
                } · ${formatDateJalali(largest.date)}`
              : '—'
          }
        >
          <Money
            amount={largest?.totalAmount ?? 0}
            className="text-base font-bold text-slate-900"
          />
        </KpiCard>
        <KpiCard
          icon={CalendarDays}
          tint="bg-indigo-50 text-indigo-700"
          title="میانگین خرید ماهانه"
          sub={`بر اساس ${formatNumber(monthsCount)} ماه اخیر`}
        >
          <Money amount={analytics.avgMonthly} className="text-base font-bold text-slate-900" />
        </KpiCard>
        <KpiCard
          icon={Clock}
          tint="bg-teal-50 text-teal-700"
          title="آخرین خرید"
          sub={
            analytics.firstFactorDate
              ? `اولین خرید: ${formatDateJalali(analytics.firstFactorDate)}`
              : undefined
          }
        >
          <div className="text-sm font-bold text-slate-900">
            {analytics.lastFactorDate ? formatDateJalali(analytics.lastFactorDate) : '—'}
          </div>
          <div className="text-[11px] text-slate-500">
            {analytics.lastFactorDate ? formatDateGregorian(analytics.lastFactorDate) : ''}
          </div>
        </KpiCard>
      </div>

      {/* Monthly Trend */}
      <Panel
        icon={<ChartColumn className="h-4 w-4" />}
        title="روند خرید ماهانه"
        subtitle={`مبالغ فاکتورهای ${company.name} به تفکیک ماه شمسی در ${formatNumber(monthsCount)} ماه اخیر`}
        action={<PeriodToggle value={monthsCount} onChange={setMonthsCount} />}
      >
        <MonthlyBarChart
          series={analytics.monthlySeries}
          selectedKey={selectedMonth?.key ?? ''}
          onSelect={setSelectedMonthKey}
          accent={isMed ? 'teal' : 'rose'}
        />

        {hasTrend && selectedMonth && (
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">{selectedMonth.label}</span>
                {selectedMonth.key === latestMonthKey && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                    جدیدترین ماه
                  </span>
                )}
                {analytics.momChangePct !== null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      analytics.momChangePct >= 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {analytics.momChangePct >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {analytics.momChangePct === 0
                      ? 'بدون تغییر نسبت به ماه قبل'
                      : `${formatPercentWhole(Math.abs(analytics.momChangePct))} ${
                          analytics.momChangePct > 0 ? 'رشد' : 'کاهش'
                        } نسبت به ماه قبل`}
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
                <div className="text-[11px] text-slate-500">سهم از کل خرید شرکت</div>
                <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                  {formatPercentWhole(selectedMonthSharePct)}
                </div>
              </div>
            </div>

            {/* Month drill-down: this company's factors in the selected month */}
            <div className="mt-4 border-t border-slate-200/70 pt-3">
              <h3 className="mb-2 text-xs font-bold text-slate-700">
                فاکتورهای {company.name} در {selectedMonth.label}
              </h3>
              <MonthFactorList rows={selectedMonthFactors} />
            </div>
          </div>
        )}
      </Panel>

      {/* Status + Payment Methods */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          icon={<ChartPie className="h-4 w-4" />}
          title="وضعیت فاکتورها"
          subtitle="تعداد و مبلغ فاکتورها به تفکیک وضعیت تسویه"
        >
          <ShareBar
            segments={analytics.statusBreakdown.map((status) => ({
              value: status.amount,
              barClass: STATUS_BAR_COLORS[status.status],
              label: `${status.label}: ${formatToman(status.amount)}`,
            }))}
          />
          <div className="mt-3 space-y-2.5">
            {analytics.statusBreakdown.map((status) => (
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

        <Panel
          icon={<Wallet className="h-4 w-4" />}
          title="روش‌های پرداخت"
          subtitle={`پرداخت‌های ثبت‌شده برای فاکتورهای ${company.name}`}
        >
          {analytics.paymentMethods.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-500">
              هنوز پرداختی برای فاکتورهای این شرکت ثبت نشده است.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  مجموع پرداخت‌ها ({formatNumber(analytics.paymentCount)} مورد)
                </span>
                <Money
                  amount={analytics.paymentTotal}
                  className="text-sm font-bold text-emerald-700"
                  rialClassName="text-emerald-600/70"
                />
              </div>
              <div className="mt-3">
                <ShareBar
                  segments={analytics.paymentMethods.map((method) => ({
                    value: method.amount,
                    barClass: PAYMENT_METHOD_STYLES[method.method].bar,
                    label: `${method.label}: ${formatToman(method.amount)}`,
                  }))}
                />
              </div>
              <div className="mt-3 space-y-2.5">
                {analytics.paymentMethods.map((method) => (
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
                        {formatNumber(method.count)} پرداخت · {formatPercentWhole(method.sharePct)}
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
      </div>

      {/* Factor Ranking */}
      <Panel
        icon={<ReceiptText className="h-4 w-4" />}
        title="رتبه‌بندی فاکتورها بر اساس مبلغ"
        subtitle="بزرگ‌ترین فاکتورهای این شرکت به همراه سهم هر فاکتور از کل خرید"
      >
        <div className="space-y-2">
          {visibleFactors.map((factor, index) => (
            <div
              key={factor.id}
              className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-slate-200"
            >
              <div className="flex items-start gap-3">
                <RankBadge rank={index + 1} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        #{formatNumber(factor.serialNumber)}
                      </span>
                      {factor.factorNumber && (
                        <span className="text-[11px] font-medium text-slate-400">
                          {factor.factorNumber}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          STATUS_PILL_COLORS[factor.status]
                        }`}
                      >
                        {STATUS_LABELS[factor.status]}
                      </span>
                    </div>
                    <div className="shrink-0">
                      <Money
                        amount={factor.totalAmount}
                        className="text-xs font-bold text-slate-900 sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="mt-1 text-[11px] text-slate-500">
                    <span>{formatDateJalali(factor.date)}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span>{formatDateGregorian(factor.date)}</span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200/70">
                      <div
                        className={`h-full rounded-full ${isMed ? 'bg-teal-600' : 'bg-rose-500'}`}
                        style={{ width: barWidth(factor.sharePct) }}
                      />
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-500 tabular-nums">
                      {formatPercentWhole(factor.sharePct)} از کل خرید شرکت
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    <span>
                      پرداخت‌شده:{' '}
                      <span className="font-semibold text-emerald-700">
                        {formatToman(factor.paidAmount)}
                      </span>
                    </span>
                    {factor.remainingAmount > 0 && (
                      <span>
                        باقیمانده:{' '}
                        <span className="font-semibold text-red-700">
                          {formatToman(factor.remainingAmount)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {analytics.topFactors.length > 5 && (
          <button
            type="button"
            onClick={() => setShowAllFactors((prev) => !prev)}
            className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            {showAllFactors ? 'نمایش کمتر' : `نمایش همه (${formatNumber(analytics.topFactors.length)} مورد)`}
            {showAllFactors ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </Panel>

      <p className="text-center text-xs leading-5 text-slate-500">
        آمار این شرکت بر اساس فاکتورها و پرداخت‌های ثبت‌شده محاسبه می‌شود · مبالغ به تومان است (۱ تومان =
        ۱۰ ریال)
      </p>
    </div>
  );
}
