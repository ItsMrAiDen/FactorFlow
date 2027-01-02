import {
  PAYMENT_METHODS,
  type AnalyticsPeriod,
  type Company,
  type CompanyComputed,
  type CompanyRole,
  type CustomDateRange,
  type DepartmentId,
  type FactorComputed,
  type FactorDirection,
  type FactorSortMode,
  type FactorStatus,
  type PaymentMethod,
  type StatsScope,
} from '../types';
import {
  formatDateGregorian,
  formatDateJalali,
  formatNumber,
  formatYear,
  roundCurrency,
  todayISO,
} from './format';
import { computeFactors, getFactorBalances } from './compute';
import { compareFactorNumbers } from './factorFilters';
import {
  getDepartmentMeta,
  getLang,
  getPaymentMethodLabel,
  getStatusLabel,
  tr,
  type AppLang,
} from './i18n';

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const GREGORIAN_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const ANALYTICS_PERIOD_ORDER: AnalyticsPeriod[] = [
  'daily',
  'weekly',
  '1m',
  '3m',
  '6m',
  '9m',
  '12m',
  'all',
  'custom',
];

interface YearMonth {
  year: number;
  month: number; // 1..12
}

const jalaliMonthFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  year: 'numeric',
  month: 'numeric',
});

function parseISODate(isoDate: string): Date | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const date = parseISODate(isoDate) ?? new Date();
  const shifted = new Date(date.getFullYear(), date.getMonth(), date.getDate() + deltaDays);
  return toISODate(shifted);
}

export function diffDaysInclusive(fromISO: string, toISO: string): number {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec(fromISO);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(toISO);
  if (!m1 || !m2) return 0;
  const utc1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const utc2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.max(1, Math.round((utc2 - utc1) / 86_400_000) + 1);
}

export function defaultCustomRange(): CustomDateRange {
  const today = todayISO();
  return {
    from: addDaysISO(today, -29),
    to: today,
  };
}

export interface AnalyticsUiState {
  period: AnalyticsPeriod;
  customRange: CustomDateRange;
  selectedKeys: string[];
  factorSort: FactorSortMode;
  drilldownSort: FactorSortMode;
}

export function defaultAnalyticsUiState(): AnalyticsUiState {
  return {
    period: '6m',
    customRange: defaultCustomRange(),
    selectedKeys: [],
    factorSort: 'amount_desc',
    drilldownSort: 'factor_num_desc',
  };
}

function jalaliFromDate(date: Date): YearMonth | null {
  const parts = jalaliMonthFormatter.formatToParts(date);
  let year = 0;
  let month = 0;
  for (const part of parts) {
    if (part.type === 'year') year = Number(part.value);
    if (part.type === 'month') month = Number(part.value);
  }
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  return { year, month };
}

export function toCalendarMonth(isoDate: string, lang: AppLang = getLang()): YearMonth | null {
  const date = parseISODate(isoDate);
  if (!date) return null;
  if (lang === 'en') {
    return { year: date.getFullYear(), month: date.getMonth() + 1 };
  }
  return jalaliFromDate(date);
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year !== b.year ? a.year - b.year : a.month - b.month;
}

export function calendarMonthKey(isoDate: string, lang: AppLang = getLang()): string | null {
  const ym = toCalendarMonth(isoDate, lang);
  return ym ? monthKey(ym.year, ym.month) : null;
}

function stepMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (((total % 12) + 12) % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

export function recentCalendarMonths(
  count: number,
  lang: AppLang = getLang(),
  from: Date = new Date()
): YearMonth[] {
  const current =
    lang === 'en'
      ? { year: from.getFullYear(), month: from.getMonth() + 1 }
      : jalaliFromDate(from) ?? { year: 1400, month: 1 };
  const months: YearMonth[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(stepMonth(current, -i));
  }
  return months;
}

export function calendarMonthLabel(
  year: number,
  month: number,
  lang: AppLang = getLang()
): string {
  if (lang === 'en') {
    return `${GREGORIAN_MONTH_SHORT[month - 1]} ${year}`;
  }
  return `${JALALI_MONTH_NAMES[month - 1]} ${formatYear(year)}`;
}

function shortDayLabel(isoDate: string, lang: AppLang = getLang()): string {
  const date = parseISODate(isoDate);
  if (!date) return isoDate;
  if (lang === 'en') {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return date.toLocaleDateString('fa-IR-u-ca-persian', { month: 'short', day: 'numeric' });
}

function fullDayLabel(isoDate: string, lang: AppLang = getLang()): string {
  if (lang === 'en') return formatDateGregorian(isoDate);
  return `${formatDateJalali(isoDate)} (${formatDateGregorian(isoDate)})`;
}

export function getAnalyticsPeriodLabel(
  period: AnalyticsPeriod,
  lang: AppLang = getLang()
): string {
  switch (period) {
    case 'daily':
      return tr('روزانه', 'Daily', lang);
    case 'weekly':
      return tr('هفتگی', 'Weekly', lang);
    case '1m':
      return tr('۱ ماه', '1 Month', lang);
    case '3m':
      return tr('۳ ماه', '3 Months', lang);
    case '6m':
      return tr('۶ ماه', '6 Months', lang);
    case '9m':
      return tr('۹ ماه', '9 Months', lang);
    case '12m':
      return tr('۱۲ ماه', '12 Months', lang);
    case 'all':
      return tr('همه زمان‌ها', 'All Time', lang);
    case 'custom':
      return tr('بازه دلخواه', 'Custom', lang);
  }
}

export interface MonthlyPoint {
  key: string;
  year: number;
  month: number;
  name: string;
  subLabel?: string;
  label: string;
  startDate?: string;
  endDate?: string;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  factorCount: number;
  medicineBilled: number;
  cosmeticsBilled: number;
  medicinePaid: number;
  cosmeticsPaid: number;
}

export type ChartBucket = MonthlyPoint;

interface BucketBuilderMeta {
  kind: 'range' | 'month';
  point: ChartBucket;
}

function makeEmptyBucket(
  key: string,
  name: string,
  label: string,
  year = 0,
  month = 0,
  subLabel?: string
): ChartBucket {
  return {
    key,
    year,
    month,
    name,
    subLabel,
    label,
    totalBilled: 0,
    totalPaid: 0,
    totalRemaining: 0,
    factorCount: 0,
    medicineBilled: 0,
    cosmeticsBilled: 0,
    medicinePaid: 0,
    cosmeticsPaid: 0,
  };
}

function buildDailyRangeBuckets(
  fromISO: string,
  toISO: string,
  lang: AppLang
): BucketBuilderMeta[] {
  const days = Math.min(62, diffDaysInclusive(fromISO, toISO));
  const metas: BucketBuilderMeta[] = [];
  for (let i = 0; i < days; i += 1) {
    const day = addDaysISO(fromISO, i);
    const point = makeEmptyBucket(day, shortDayLabel(day, lang), fullDayLabel(day, lang));
    point.startDate = day;
    point.endDate = day;
    metas.push({ kind: 'range', point });
  }
  return metas;
}

function buildWeeklyRangeBuckets(
  fromISO: string,
  toISO: string,
  lang: AppLang
): BucketBuilderMeta[] {
  const metas: BucketBuilderMeta[] = [];
  let cursor = fromISO;
  let index = 1;
  while (cursor <= toISO && index <= 24) {
    const rawEnd = addDaysISO(cursor, 6);
    const end = rawEnd > toISO ? toISO : rawEnd;
    const startText = shortDayLabel(cursor, lang);
    const endText = shortDayLabel(end, lang);
    const name = startText;
    const subLabel = lang === 'en' ? `– ${endText}` : `تا ${endText}`;
    const label = lang === 'en' ? `${startText} – ${endText}` : `${startText} تا ${endText}`;
    const point = makeEmptyBucket(`w:${cursor}:${end}`, name, label, 0, 0, subLabel);
    point.startDate = cursor;
    point.endDate = end;
    metas.push({ kind: 'range', point });
    cursor = addDaysISO(end, 1);
    index += 1;
  }
  return metas;
}

function buildMonthSpanBuckets(months: YearMonth[], lang: AppLang): BucketBuilderMeta[] {
  return months.map(({ year, month }) => {
    const key = monthKey(year, month);
    const name = lang === 'en' ? GREGORIAN_MONTH_SHORT[month - 1] : JALALI_MONTH_NAMES[month - 1];
    const label = calendarMonthLabel(year, month, lang);
    const point = makeEmptyBucket(key, name, label, year, month);
    return { kind: 'month', point };
  });
}

function normalizeCustomRange(range?: CustomDateRange): { from: string; to: string } {
  const fallback = defaultCustomRange();
  const a = range?.from && /^\d{4}-\d{2}-\d{2}$/.test(range.from) ? range.from : fallback.from;
  const b = range?.to && /^\d{4}-\d{2}-\d{2}$/.test(range.to) ? range.to : fallback.to;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

export interface PeriodSeriesBuildResult {
  series: ChartBucket[];
  periodFactors: FactorComputed[];
  bucketKeyByFactorId: Map<string, string>;
  granularity: 'day' | 'week' | 'month';
  rangeLabel: string;
}

export function buildPeriodSeries(
  factors: FactorComputed[],
  scope: StatsScope,
  period: AnalyticsPeriod,
  customRange?: CustomDateRange,
  lang: AppLang = getLang()
): PeriodSeriesBuildResult {
  const today = todayISO();
  const nowDate = new Date();
  const scoped = factors.filter((f) => scope === 'all' || f.department === scope);

  let metas: BucketBuilderMeta[] = [];
  let granularity: 'day' | 'week' | 'month' = 'month';
  let rangeLabel = '';

  if (period === 'daily') {
    const from = addDaysISO(today, -13);
    metas = buildDailyRangeBuckets(from, today, lang);
    granularity = 'day';
    rangeLabel =
      lang === 'en'
        ? `Last 14 Days (${shortDayLabel(from, 'en')} – ${shortDayLabel(today, 'en')})`
        : `۱۴ روز اخیر (${shortDayLabel(from, 'fa')} تا ${shortDayLabel(today, 'fa')})`;
  } else if (period === 'weekly') {
    const from = addDaysISO(today, -55);
    metas = buildWeeklyRangeBuckets(from, today, lang);
    granularity = 'week';
    rangeLabel =
      lang === 'en'
        ? `Last 8 Weeks (${shortDayLabel(from, 'en')} – ${shortDayLabel(today, 'en')})`
        : `۸ هفته اخیر (${shortDayLabel(from, 'fa')} تا ${shortDayLabel(today, 'fa')})`;
  } else if (period === '1m') {
    const from = addDaysISO(today, -29);
    metas = buildDailyRangeBuckets(from, today, lang);
    granularity = 'day';
    rangeLabel =
      lang === 'en'
        ? `Last 30 Days (${shortDayLabel(from, 'en')} – ${shortDayLabel(today, 'en')})`
        : `۳۰ روز اخیر (${shortDayLabel(from, 'fa')} تا ${shortDayLabel(today, 'fa')})`;
  } else if (period === '3m' || period === '6m' || period === '9m' || period === '12m') {
    const count = period === '3m' ? 3 : period === '6m' ? 6 : period === '9m' ? 9 : 12;
    metas = buildMonthSpanBuckets(recentCalendarMonths(count, lang, nowDate), lang);
    granularity = 'month';
    rangeLabel = tr(`${formatNumber(count)} ماه اخیر`, `Last ${count} Months`, lang);
  } else if (period === 'all') {
    const current =
      lang === 'en'
        ? { year: nowDate.getFullYear(), month: nowDate.getMonth() + 1 }
        : jalaliFromDate(nowDate) ?? { year: 1400, month: 1 };

    let minYm: YearMonth | null = null;
    let maxYm: YearMonth = current;
    const activeMonthKeys = new Set<string>();

    for (const f of scoped) {
      const ym = toCalendarMonth(f.date, lang);
      if (!ym) continue;
      activeMonthKeys.add(monthKey(ym.year, ym.month));
      if (!minYm || compareYearMonth(ym, minYm) < 0) minYm = ym;
      if (compareYearMonth(ym, maxYm) > 0) maxYm = ym;
    }

    const sixBack = stepMonth(current, -5);
    const startYm = minYm && compareYearMonth(minYm, sixBack) < 0 ? minYm : sixBack;

    // Walk chronologically up to 36 continuous months; if history exceeds 36 months, include active months only.
    const months: YearMonth[] = [];
    let cursor = startYm;
    let guard = 0;
    while (compareYearMonth(cursor, maxYm) <= 0 && guard < 36) {
      months.push(cursor);
      cursor = stepMonth(cursor, 1);
      guard += 1;
    }
    if (compareYearMonth(cursor, maxYm) <= 0) {
      // Sparse fallback when history spans more than 36 months
      const sparse = Array.from(activeMonthKeys)
        .sort()
        .map((key) => {
          const [y, m] = key.split('-').map(Number);
          return { year: y, month: m };
        });
      metas = buildMonthSpanBuckets(sparse, lang);
    } else {
      metas = buildMonthSpanBuckets(months, lang);
    }
    granularity = 'month';
    rangeLabel = tr('تمام سوابق ثبت‌شده', 'All Recorded History', lang);
  } else {
    // Custom date range
    const { from, to } = normalizeCustomRange(customRange);
    const days = diffDaysInclusive(from, to);
    if (days <= 35) {
      metas = buildDailyRangeBuckets(from, to, lang);
      granularity = 'day';
    } else if (days <= 126) {
      metas = buildWeeklyRangeBuckets(from, to, lang);
      granularity = 'week';
    } else {
      const fromYm = toCalendarMonth(from, lang) ?? toCalendarMonth(today, lang)!;
      const toYm = toCalendarMonth(to, lang) ?? toCalendarMonth(today, lang)!;
      const months: YearMonth[] = [];
      let cursor = fromYm;
      let guard = 0;
      while (compareYearMonth(cursor, toYm) <= 0 && guard < 48) {
        months.push(cursor);
        cursor = stepMonth(cursor, 1);
        guard += 1;
      }
      metas = buildMonthSpanBuckets(months, lang);
      granularity = 'month';
    }
    rangeLabel = `${fullDayLabel(from, lang)} – ${fullDayLabel(to, lang)}`;
  }

  const byKey = new Map<string, BucketBuilderMeta>();
  for (const meta of metas) {
    byKey.set(meta.point.key, meta);
  }

  const bucketKeyByFactorId = new Map<string, string>();
  const periodFactors: FactorComputed[] = [];

  for (const f of scoped) {
    if (period === 'custom') {
      const { from, to } = normalizeCustomRange(customRange);
      if (f.date < from || f.date > to) continue;
    }

    let matchedMeta: BucketBuilderMeta | undefined;
    if (granularity === 'month') {
      const ym = toCalendarMonth(f.date, lang);
      if (ym) {
        matchedMeta = byKey.get(monthKey(ym.year, ym.month));
      }
    } else {
      matchedMeta = metas.find(
        (meta) =>
          meta.point.startDate !== undefined &&
          meta.point.endDate !== undefined &&
          f.date >= meta.point.startDate &&
          f.date <= meta.point.endDate
      );
    }

    if (!matchedMeta) continue;
    periodFactors.push(f);
    bucketKeyByFactorId.set(f.id, matchedMeta.point.key);

    const p = matchedMeta.point;
    p.totalBilled += f.totalAmount;
    p.totalPaid += f.paidAmount;
    p.totalRemaining += f.remainingAmount;
    p.factorCount += 1;
    if (f.department === 'medicine') {
      p.medicineBilled += f.totalAmount;
      p.medicinePaid += f.paidAmount;
    } else {
      p.cosmeticsBilled += f.totalAmount;
      p.cosmeticsPaid += f.paidAmount;
    }
  }

  const series = metas.map(({ point }) => {
    point.totalBilled = roundCurrency(point.totalBilled);
    point.totalPaid = roundCurrency(point.totalPaid);
    point.totalRemaining = roundCurrency(point.totalRemaining);
    point.medicineBilled = roundCurrency(point.medicineBilled);
    point.cosmeticsBilled = roundCurrency(point.cosmeticsBilled);
    point.medicinePaid = roundCurrency(point.medicinePaid);
    point.cosmeticsPaid = roundCurrency(point.cosmeticsPaid);
    return point;
  });

  return { series, periodFactors, bucketKeyByFactorId, granularity, rangeLabel };
}

export function buildMonthlySeries(
  factors: FactorComputed[],
  scope: StatsScope,
  monthsCount: number,
  lang: AppLang = getLang()
): MonthlyPoint[] {
  const period: AnalyticsPeriod =
    monthsCount === 3
      ? '3m'
      : monthsCount === 9
        ? '9m'
        : monthsCount === 12
          ? '12m'
          : '6m';
  return buildPeriodSeries(factors, scope, period, undefined, lang).series;
}

export interface CompanyStatRow {
  companyId: string;
  name: string;
  department: DepartmentId;
  role: CompanyRole;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  weOweRemaining: number;
  theyOweRemaining: number;
  factorCount: number;
  settledCount: number;
  lastFactorDate: string;
  sharePct: number;
  paidPct: number;
  debtSharePct: number;
  receivableSharePct: number;
}

export interface StatusStat {
  status: FactorStatus;
  label: string;
  count: number;
  amount: number;
  sharePct: number;
}

export interface PaymentStatItem {
  id: string;
  datePaid: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  notes: string;
  factorId: string;
  factorSerial: number;
  factorNumber: string;
  companyId: string;
  companyName: string;
  department: DepartmentId;
}

export interface MethodStat {
  method: PaymentMethod;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
  payments: PaymentStatItem[];
}

export interface DeptStat {
  department: DepartmentId;
  name: string;
  shortName: string;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  factorCount: number;
  companyCount: number;
  sharePct: number;
  paidPct: number;
}

export interface FactorStatRow {
  id: string;
  serialNumber: number;
  factorNumber: string;
  companyId: string;
  companyName: string;
  department: DepartmentId;
  date: string;
  items: string;
  notes: string;
  hasReceipt: boolean;
  paymentCount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  overpaidAmount: number;
  status: FactorStatus;
  direction: FactorDirection;
  sharePct: number;
}

export function sortFactorRows(rows: FactorStatRow[], mode: FactorSortMode): FactorStatRow[] {
  const copy = [...rows];
  const locale = getLang() === 'en' ? 'en' : 'fa';
  const statusRank: Record<FactorStatus, number> = { unpaid: 0, partial: 1, settled: 2 };
  copy.sort((a, b) => {
    switch (mode) {
      case 'factor_num_desc':
        return compareFactorNumbers(a.factorNumber, b.factorNumber, 'desc', a.serialNumber, b.serialNumber);
      case 'factor_num_asc':
        return compareFactorNumbers(a.factorNumber, b.factorNumber, 'asc', a.serialNumber, b.serialNumber);
      case 'date_desc':
        return b.date.localeCompare(a.date) || b.serialNumber - a.serialNumber;
      case 'date_asc':
        return a.date.localeCompare(b.date) || a.serialNumber - b.serialNumber;
      case 'amount_desc':
        return b.totalAmount - a.totalAmount || b.date.localeCompare(a.date);
      case 'amount_asc':
        return a.totalAmount - b.totalAmount || b.date.localeCompare(a.date);
      case 'remaining_desc':
        return b.remainingAmount - a.remainingAmount || b.date.localeCompare(a.date);
      case 'remaining_asc':
        return a.remainingAmount - b.remainingAmount || b.date.localeCompare(a.date);
      case 'paid_desc':
        return b.paidAmount - a.paidAmount || b.date.localeCompare(a.date);
      case 'paid_asc':
        return a.paidAmount - b.paidAmount || b.date.localeCompare(a.date);
      case 'serial_desc':
        return b.serialNumber - a.serialNumber;
      case 'serial_asc':
        return a.serialNumber - b.serialNumber;
      case 'company_asc':
        return (
          a.companyName.localeCompare(b.companyName, locale) ||
          b.date.localeCompare(a.date)
        );
      case 'company_desc':
        return (
          b.companyName.localeCompare(a.companyName, locale) ||
          b.date.localeCompare(a.date)
        );
      case 'status_asc':
        return statusRank[a.status] - statusRank[b.status] || b.remainingAmount - a.remainingAmount;
      case 'direction_asc':
        return a.direction.localeCompare(b.direction) || b.remainingAmount - a.remainingAmount;
    }
  });
  return copy;
}

export function factorRowsInMonth(
  rows: FactorStatRow[],
  key: string,
  lang: AppLang = getLang()
): FactorStatRow[] {
  return rows
    .filter((row) => calendarMonthKey(row.date, lang) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || b.totalAmount - a.totalAmount);
}

export interface AnalyticsStats {
  scope: StatsScope;
  period: AnalyticsPeriod;
  monthsCount: number;
  rangeLabel: string;
  granularity: 'day' | 'week' | 'month';
  selectedBucketKeys: string[];
  companyCount: number;
  activeCompanyCount: number;
  settledCompanies: number;
  indebtedCompanies: number;
  factorCount: number;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  weOweRemaining: number;
  theyOweRemaining: number;
  paidPct: number;
  remainingPct: number;
  paymentCount: number;
  paymentTotal: number;
  avgFactor: number;
  avgMonthly: number;
  momChangePct: number | null;
  firstFactorDate: string;
  lastFactorDate: string;
  monthlySeries: ChartBucket[];
  bucketKeyByFactorId: Map<string, string>;
  periodFactors: FactorStatRow[];
  activeBucketSummary: {
    factorCount: number;
    totalBilled: number;
    totalPaid: number;
    totalRemaining: number;
    medicineBilled: number;
    cosmeticsBilled: number;
    sharePct: number;
    selectedBuckets: ChartBucket[];
  };
  topSuppliers: CompanyStatRow[];
  debtors: CompanyStatRow[];
  creditors: CompanyStatRow[];
  departmentBreakdown: DeptStat[];
  statusBreakdown: StatusStat[];
  paymentMethods: MethodStat[];
  topFactors: FactorStatRow[];
  largestFactor: FactorStatRow | null;
}

const STATUS_ORDER: FactorStatus[] = ['settled', 'partial', 'unpaid'];

export interface AnalyticsQueryOptions {
  period?: AnalyticsPeriod;
  customRange?: CustomDateRange;
  selectedKeys?: string[];
  lang?: AppLang;
}

function summarizeBucketSelection(
  series: ChartBucket[],
  periodFactors: FactorComputed[],
  bucketKeyByFactorId: Map<string, string>,
  selectedKeys: string[],
  periodTotalBilled: number
) {
  const keySet = new Set(selectedKeys.filter((k) => series.some((b) => b.key === k)));
  const selectedBuckets =
    keySet.size > 0 ? series.filter((b) => keySet.has(b.key)) : [];
  const activeFactors =
    keySet.size > 0
      ? periodFactors.filter((f) => {
          const bk = bucketKeyByFactorId.get(f.id);
          return bk !== undefined && keySet.has(bk);
        })
      : periodFactors;

  const totalBilled = roundCurrency(activeFactors.reduce((s, f) => s + f.totalAmount, 0));
  const totalPaid = roundCurrency(activeFactors.reduce((s, f) => s + f.paidAmount, 0));
  const totalRemaining = roundCurrency(activeFactors.reduce((s, f) => s + f.remainingAmount, 0));
  const medicineBilled = roundCurrency(
    activeFactors.filter((f) => f.department === 'medicine').reduce((s, f) => s + f.totalAmount, 0)
  );
  const cosmeticsBilled = roundCurrency(
    activeFactors.filter((f) => f.department === 'cosmetics').reduce((s, f) => s + f.totalAmount, 0)
  );
  const sharePct =
    keySet.size === 0
      ? 100
      : periodTotalBilled > 0
        ? Math.min(100, (totalBilled / periodTotalBilled) * 100)
        : 0;

  return {
    keySet,
    selectedBuckets,
    activeFactors,
    summary: {
      factorCount: activeFactors.length,
      totalBilled,
      totalPaid,
      totalRemaining,
      medicineBilled,
      cosmeticsBilled,
      sharePct,
      selectedBuckets,
    },
  };
}

function buildFactorStatRows(
  factors: FactorComputed[],
  companyById: Map<string, Company>,
  totalBilled: number,
  lang: AppLang
): FactorStatRow[] {
  return [...factors]
    .sort((a, b) => b.totalAmount - a.totalAmount || b.date.localeCompare(a.date))
    .map((f) => {
      const c = companyById.get(f.companyId);
      return {
        id: f.id,
        serialNumber: f.serialNumber,
        factorNumber: f.factorNumber,
        companyId: f.companyId,
        companyName: c?.name ?? tr('شرکت حذف‌شده', 'Deleted Company', lang),
        department: c?.department ?? f.department,
        date: f.date,
        items: f.items,
        notes: f.notes,
        hasReceipt: f.hasReceipt,
        paymentCount: f.payments.length,
        totalAmount: f.totalAmount,
        paidAmount: f.paidAmount,
        remainingAmount: f.remainingAmount,
        overpaidAmount: f.overpaidAmount,
        status: f.status,
        direction: f.direction,
        sharePct: totalBilled > 0 ? (f.totalAmount / totalBilled) * 100 : 0,
      };
    });
}

export function computeAnalytics(
  companies: Company[],
  computedFactors: FactorComputed[],
  scope: StatsScope,
  monthsCountOrOptions: number | AnalyticsQueryOptions = { period: '6m' },
  maybeLang?: AppLang
): AnalyticsStats {
  const opts: AnalyticsQueryOptions =
    typeof monthsCountOrOptions === 'number'
      ? {
          period:
            monthsCountOrOptions === 3
              ? '3m'
              : monthsCountOrOptions === 9
                ? '9m'
                : monthsCountOrOptions === 12
                  ? '12m'
                  : '6m',
          lang: maybeLang,
        }
      : monthsCountOrOptions;

  const lang = opts.lang ?? getLang();
  const period: AnalyticsPeriod = opts.period ?? 'all';
  const selectedKeys = opts.selectedKeys ?? [];
  const locale = lang === 'en' ? 'en' : 'fa';

  const scopedCompanies = companies.filter((c) => scope === 'all' || c.department === scope);
  const companyById = new Map(companies.map((c) => [c.id, c]));

  const seriesResult = buildPeriodSeries(computedFactors, scope, period, opts.customRange, lang);
  const periodTotalBilled = roundCurrency(
    seriesResult.periodFactors.reduce((sum, f) => sum + f.totalAmount, 0)
  );

  const selection = summarizeBucketSelection(
    seriesResult.series,
    seriesResult.periodFactors,
    seriesResult.bucketKeyByFactorId,
    selectedKeys,
    periodTotalBilled
  );

  const activeFactors = selection.activeFactors;

  let totalBilled = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let weOweRemaining = 0;
  let theyOweRemaining = 0;
  let paymentCount = 0;
  let paymentTotal = 0;

  const statusAcc = new Map<FactorStatus, { count: number; amount: number }>();
  const methodAcc = new Map<
    PaymentMethod,
    { amount: number; count: number; payments: PaymentStatItem[] }
  >();
  const byCompany = new Map<string, FactorComputed[]>();

  for (const f of activeFactors) {
    totalBilled += f.totalAmount;
    totalPaid += f.paidAmount;
    totalRemaining += f.remainingAmount;
    const balances = getFactorBalances(f);
    weOweRemaining += balances.weOwe;
    theyOweRemaining += balances.theyOwe;

    const statusEntry = statusAcc.get(f.status) ?? { count: 0, amount: 0 };
    statusEntry.count += 1;
    statusEntry.amount += f.totalAmount;
    statusAcc.set(f.status, statusEntry);

    const list = byCompany.get(f.companyId);
    if (list) list.push(f);
    else byCompany.set(f.companyId, [f]);

    const c = companyById.get(f.companyId);
    for (const p of f.payments) {
      paymentCount += 1;
      paymentTotal += p.amount;
      const entry = methodAcc.get(p.method) ?? { amount: 0, count: 0, payments: [] };
      entry.amount += p.amount;
      entry.count += 1;
      entry.payments.push({
        id: p.id,
        datePaid: p.datePaid,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        factorId: f.id,
        factorSerial: f.serialNumber,
        factorNumber: f.factorNumber,
        companyId: f.companyId,
        companyName: c?.name ?? tr('شرکت حذف‌شده', 'Deleted Company', lang),
        department: c?.department ?? f.department,
      });
      methodAcc.set(p.method, entry);
    }
  }

  totalBilled = roundCurrency(totalBilled);
  totalPaid = roundCurrency(totalPaid);
  totalRemaining = roundCurrency(totalRemaining);
  weOweRemaining = roundCurrency(weOweRemaining);
  theyOweRemaining = roundCurrency(theyOweRemaining);
  paymentTotal = roundCurrency(paymentTotal);

  const paidPct = totalBilled > 0 ? Math.min(100, (totalPaid / totalBilled) * 100) : 0;
  const remainingPct = totalBilled > 0 ? Math.max(0, 100 - paidPct) : 0;

  const companyRows: CompanyStatRow[] = [];
  for (const c of scopedCompanies) {
    const list = byCompany.get(c.id);
    if (!list || list.length === 0) continue;

    let billed = 0;
    let paid = 0;
    let remaining = 0;
    let owe = 0;
    let owedToUs = 0;
    let settled = 0;
    let lastDate = '';
    for (const f of list) {
      billed += f.totalAmount;
      paid += f.paidAmount;
      remaining += f.remainingAmount;
      const balances = getFactorBalances(f);
      owe += balances.weOwe;
      owedToUs += balances.theyOwe;
      if (f.status === 'settled') settled += 1;
      if (f.date > lastDate) lastDate = f.date;
    }
    billed = roundCurrency(billed);
    paid = roundCurrency(paid);
    remaining = roundCurrency(remaining);

    companyRows.push({
      companyId: c.id,
      name: c.name,
      department: c.department,
      role: c.role,
      totalBilled: billed,
      totalPaid: paid,
      totalRemaining: remaining,
      weOweRemaining: roundCurrency(owe),
      theyOweRemaining: roundCurrency(owedToUs),
      factorCount: list.length,
      settledCount: settled,
      lastFactorDate: lastDate,
      sharePct: totalBilled > 0 ? (billed / totalBilled) * 100 : 0,
      paidPct: billed > 0 ? Math.min(100, (paid / billed) * 100) : 0,
      debtSharePct: 0,
      receivableSharePct: 0,
    });
  }

  const topSuppliers = [...companyRows].sort(
    (a, b) => b.totalBilled - a.totalBilled || a.name.localeCompare(b.name, locale)
  );
  const debtors = companyRows
    .filter((r) => r.weOweRemaining > 0.005)
    .sort((a, b) => b.weOweRemaining - a.weOweRemaining || a.name.localeCompare(b.name, locale));
  const creditors = companyRows
    .filter((r) => r.theyOweRemaining > 0.005)
    .sort(
      (a, b) => b.theyOweRemaining - a.theyOweRemaining || a.name.localeCompare(b.name, locale)
    );

  for (const r of debtors) {
    r.debtSharePct = weOweRemaining > 0 ? (r.weOweRemaining / weOweRemaining) * 100 : 0;
  }
  for (const r of creditors) {
    r.receivableSharePct = theyOweRemaining > 0 ? (r.theyOweRemaining / theyOweRemaining) * 100 : 0;
  }

  const monthlySeries = seriesResult.series;
  const avgMonthly =
    monthlySeries.length > 0
      ? roundCurrency(
          monthlySeries.reduce((sum, point) => sum + point.totalBilled, 0) / monthlySeries.length
        )
      : 0;

  const lastPoint = monthlySeries[monthlySeries.length - 1];
  const prevPoint = monthlySeries[monthlySeries.length - 2];
  const momChangePct =
    lastPoint && prevPoint && prevPoint.totalBilled > 0
      ? Math.round(((lastPoint.totalBilled - prevPoint.totalBilled) / prevPoint.totalBilled) * 100)
      : null;

  let firstFactorDate = '';
  let lastFactorDate = '';
  for (const f of activeFactors) {
    if (!f.date) continue;
    if (!firstFactorDate || f.date < firstFactorDate) firstFactorDate = f.date;
    if (!lastFactorDate || f.date > lastFactorDate) lastFactorDate = f.date;
  }

  const periodFactorRows = buildFactorStatRows(
    seriesResult.periodFactors,
    companyById,
    periodTotalBilled,
    lang
  );
  const topFactors = buildFactorStatRows(activeFactors, companyById, totalBilled, lang);

  const statusBreakdown: StatusStat[] = STATUS_ORDER.map((status) => {
    const entry = statusAcc.get(status) ?? { count: 0, amount: 0 };
    return {
      status,
      label: getStatusLabel(status, lang),
      count: entry.count,
      amount: roundCurrency(entry.amount),
      sharePct: totalBilled > 0 ? (entry.amount / totalBilled) * 100 : 0,
    };
  });

  const paymentMethods: MethodStat[] = PAYMENT_METHODS.filter(
    (method) => (methodAcc.get(method)?.count ?? 0) > 0
  )
    .map((method) => {
      const entry = methodAcc.get(method) ?? { amount: 0, count: 0, payments: [] };
      const sortedPayments = [...entry.payments].sort((a, b) =>
        b.datePaid.localeCompare(a.datePaid)
      );
      return {
        method,
        label: getPaymentMethodLabel(method, lang),
        amount: roundCurrency(entry.amount),
        count: entry.count,
        sharePct: paymentTotal > 0 ? (entry.amount / paymentTotal) * 100 : 0,
        payments: sortedPayments,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const departmentIds: DepartmentId[] = ['medicine', 'cosmetics'];
  const departmentBreakdown: DeptStat[] = departmentIds.map((department) => {
    const list = activeFactors.filter((f) => f.department === department);
    const billed = roundCurrency(list.reduce((sum, f) => sum + f.totalAmount, 0));
    const paid = roundCurrency(list.reduce((sum, f) => sum + f.paidAmount, 0));
    const remaining = roundCurrency(list.reduce((sum, f) => sum + f.remainingAmount, 0));
    const meta = getDepartmentMeta(department, lang);
    return {
      department,
      name: meta.name,
      shortName: meta.shortName,
      totalBilled: billed,
      totalPaid: paid,
      totalRemaining: remaining,
      factorCount: list.length,
      companyCount: companies.filter((c) => c.department === department).length,
      sharePct: totalBilled > 0 ? (billed / totalBilled) * 100 : 0,
      paidPct: billed > 0 ? Math.min(100, (paid / billed) * 100) : 0,
    };
  });

  return {
    scope,
    period,
    monthsCount: monthlySeries.length,
    rangeLabel: seriesResult.rangeLabel,
    granularity: seriesResult.granularity,
    selectedBucketKeys: Array.from(selection.keySet),
    companyCount: scopedCompanies.length,
    activeCompanyCount: companyRows.length,
    settledCompanies: companyRows.filter(
      (r) => r.weOweRemaining <= 0.005 && r.theyOweRemaining <= 0.005
    ).length,
    indebtedCompanies: debtors.length,
    factorCount: activeFactors.length,
    totalBilled,
    totalPaid,
    totalRemaining,
    weOweRemaining,
    theyOweRemaining,
    paidPct,
    remainingPct,
    paymentCount,
    paymentTotal,
    avgFactor: activeFactors.length > 0 ? roundCurrency(totalBilled / activeFactors.length) : 0,
    avgMonthly,
    momChangePct,
    firstFactorDate,
    lastFactorDate,
    monthlySeries,
    bucketKeyByFactorId: seriesResult.bucketKeyByFactorId,
    periodFactors: periodFactorRows,
    activeBucketSummary: selection.summary,
    topSuppliers,
    debtors,
    creditors,
    departmentBreakdown,
    statusBreakdown,
    paymentMethods,
    topFactors,
    largestFactor: topFactors[0] ?? null,
  };
}

export interface CompanyAnalytics {
  companyId: string;
  period: AnalyticsPeriod;
  monthsCount: number;
  rangeLabel: string;
  granularity: 'day' | 'week' | 'month';
  selectedBucketKeys: string[];
  factorCount: number;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  weOweRemaining: number;
  theyOweRemaining: number;
  paidPct: number;
  remainingPct: number;
  paymentCount: number;
  paymentTotal: number;
  avgFactor: number;
  avgMonthly: number;
  momChangePct: number | null;
  firstFactorDate: string;
  lastFactorDate: string;
  monthlySeries: ChartBucket[];
  bucketKeyByFactorId: Map<string, string>;
  periodFactors: FactorStatRow[];
  activeBucketSummary: AnalyticsStats['activeBucketSummary'];
  statusBreakdown: StatusStat[];
  paymentMethods: MethodStat[];
  topFactors: FactorStatRow[];
  largestFactor: FactorStatRow | null;
  settledCount: number;
  partialCount: number;
  unpaidCount: number;
}

export function computeCompanyAnalytics(
  company: CompanyComputed,
  factors: FactorComputed[],
  monthsCountOrOptions: number | AnalyticsQueryOptions = 6,
  maybeLang?: AppLang
): CompanyAnalytics {
  const opts: AnalyticsQueryOptions =
    typeof monthsCountOrOptions === 'number'
      ? {
          period:
            monthsCountOrOptions === 3
              ? '3m'
              : monthsCountOrOptions === 9
                ? '9m'
                : monthsCountOrOptions === 12
                  ? '12m'
                  : '6m',
          lang: maybeLang,
        }
      : monthsCountOrOptions;

  const lang = opts.lang ?? getLang();
  const period: AnalyticsPeriod = opts.period ?? 'all';
  const selectedKeys = opts.selectedKeys ?? [];
  const companyMap = new Map<string, Company>([[company.id, company]]);

  const seriesResult = buildPeriodSeries(
    factors,
    company.department,
    period,
    opts.customRange,
    lang
  );
  const periodTotalBilled = roundCurrency(
    seriesResult.periodFactors.reduce((sum, f) => sum + f.totalAmount, 0)
  );
  const selection = summarizeBucketSelection(
    seriesResult.series,
    seriesResult.periodFactors,
    seriesResult.bucketKeyByFactorId,
    selectedKeys,
    periodTotalBilled
  );

  const activeFactors = selection.activeFactors;

  let totalBilled = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let weOweRemaining = 0;
  let theyOweRemaining = 0;
  let paymentCount = 0;
  let paymentTotal = 0;

  const statusAcc = new Map<FactorStatus, { count: number; amount: number }>();
  const methodAcc = new Map<
    PaymentMethod,
    { amount: number; count: number; payments: PaymentStatItem[] }
  >();

  for (const f of activeFactors) {
    totalBilled += f.totalAmount;
    totalPaid += f.paidAmount;
    totalRemaining += f.remainingAmount;
    const balances = getFactorBalances(f);
    weOweRemaining += balances.weOwe;
    theyOweRemaining += balances.theyOwe;

    const statusEntry = statusAcc.get(f.status) ?? { count: 0, amount: 0 };
    statusEntry.count += 1;
    statusEntry.amount += f.totalAmount;
    statusAcc.set(f.status, statusEntry);

    for (const p of f.payments) {
      paymentCount += 1;
      paymentTotal += p.amount;
      const entry = methodAcc.get(p.method) ?? { amount: 0, count: 0, payments: [] };
      entry.amount += p.amount;
      entry.count += 1;
      entry.payments.push({
        id: p.id,
        datePaid: p.datePaid,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        notes: p.notes,
        factorId: f.id,
        factorSerial: f.serialNumber,
        factorNumber: f.factorNumber,
        companyId: company.id,
        companyName: company.name,
        department: company.department,
      });
      methodAcc.set(p.method, entry);
    }
  }

  totalBilled = roundCurrency(totalBilled);
  totalPaid = roundCurrency(totalPaid);
  totalRemaining = roundCurrency(totalRemaining);
  weOweRemaining = roundCurrency(weOweRemaining);
  theyOweRemaining = roundCurrency(theyOweRemaining);
  paymentTotal = roundCurrency(paymentTotal);

  const paidPct = totalBilled > 0 ? Math.min(100, (totalPaid / totalBilled) * 100) : 0;
  const remainingPct = totalBilled > 0 ? Math.max(0, 100 - paidPct) : 0;

  const sortedDates = activeFactors
    .map((f) => f.date)
    .filter(Boolean)
    .sort();
  const firstFactorDate = sortedDates[0] ?? '';
  const lastFactorDate = sortedDates[sortedDates.length - 1] ?? '';

  const monthlySeries = seriesResult.series;
  const avgMonthly =
    monthlySeries.length > 0
      ? roundCurrency(
          monthlySeries.reduce((sum, point) => sum + point.totalBilled, 0) / monthlySeries.length
        )
      : 0;

  const lastPoint = monthlySeries[monthlySeries.length - 1];
  const prevPoint = monthlySeries[monthlySeries.length - 2];
  const momChangePct =
    lastPoint && prevPoint && prevPoint.totalBilled > 0
      ? Math.round(((lastPoint.totalBilled - prevPoint.totalBilled) / prevPoint.totalBilled) * 100)
      : null;

  const periodFactorRows = buildFactorStatRows(
    seriesResult.periodFactors,
    companyMap,
    periodTotalBilled,
    lang
  );
  const topFactors = buildFactorStatRows(activeFactors, companyMap, totalBilled, lang);

  const statusBreakdown: StatusStat[] = STATUS_ORDER.map((status) => {
    const entry = statusAcc.get(status) ?? { count: 0, amount: 0 };
    return {
      status,
      label: getStatusLabel(status, lang),
      count: entry.count,
      amount: roundCurrency(entry.amount),
      sharePct: totalBilled > 0 ? (entry.amount / totalBilled) * 100 : 0,
    };
  });

  const paymentMethods: MethodStat[] = PAYMENT_METHODS.filter(
    (method) => (methodAcc.get(method)?.count ?? 0) > 0
  )
    .map((method) => {
      const entry = methodAcc.get(method) ?? { amount: 0, count: 0, payments: [] };
      const sortedPayments = [...entry.payments].sort((a, b) =>
        b.datePaid.localeCompare(a.datePaid)
      );
      return {
        method,
        label: getPaymentMethodLabel(method, lang),
        amount: roundCurrency(entry.amount),
        count: entry.count,
        sharePct: paymentTotal > 0 ? (entry.amount / paymentTotal) * 100 : 0,
        payments: sortedPayments,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    companyId: company.id,
    period,
    monthsCount: monthlySeries.length,
    rangeLabel: seriesResult.rangeLabel,
    granularity: seriesResult.granularity,
    selectedBucketKeys: Array.from(selection.keySet),
    factorCount: activeFactors.length,
    totalBilled,
    totalPaid,
    totalRemaining,
    weOweRemaining,
    theyOweRemaining,
    paidPct,
    remainingPct,
    paymentCount,
    paymentTotal,
    avgFactor: activeFactors.length > 0 ? roundCurrency(totalBilled / activeFactors.length) : 0,
    avgMonthly,
    momChangePct,
    firstFactorDate,
    lastFactorDate,
    monthlySeries,
    bucketKeyByFactorId: seriesResult.bucketKeyByFactorId,
    periodFactors: periodFactorRows,
    activeBucketSummary: selection.summary,
    statusBreakdown,
    paymentMethods,
    topFactors,
    largestFactor: topFactors[0] ?? null,
    settledCount: statusAcc.get('settled')?.count ?? 0,
    partialCount: statusAcc.get('partial')?.count ?? 0,
    unpaidCount: statusAcc.get('unpaid')?.count ?? 0,
  };
}

// Re-export computeFactors so consumers using only analytics keep working
export { computeFactors };
