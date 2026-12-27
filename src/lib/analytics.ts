import {
  DEPARTMENTS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  type Company,
  type CompanyComputed,
  type CompanyRole,
  type DepartmentId,
  type FactorComputed,
  type FactorDirection,
  type FactorStatus,
  type PaymentMethod,
  type StatsScope,
} from '../types';
import { roundCurrency } from './format';
import { getFactorBalances } from './compute';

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

interface JalaliYearMonth {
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

function jalaliFromDate(date: Date): JalaliYearMonth | null {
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

/** Jalali (Persian calendar) year and month for an ISO date (YYYY-MM-DD). */
export function toJalaliMonth(isoDate: string): JalaliYearMonth | null {
  const date = parseISODate(isoDate);
  return date ? jalaliFromDate(date) : null;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Jalali month key (e.g. "1405-09") for an ISO date, or null for invalid dates. */
export function jalaliMonthKey(isoDate: string): string | null {
  const jm = toJalaliMonth(isoDate);
  return jm ? monthKey(jm.year, jm.month) : null;
}

function stepMonth({ year, month }: JalaliYearMonth, delta: number): JalaliYearMonth {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/** Last `count` Jalali months ending with the current month, oldest first. */
export function recentJalaliMonths(count: number, from: Date = new Date()): JalaliYearMonth[] {
  const current = jalaliFromDate(from) ?? { year: 1400, month: 1 };
  const months: JalaliYearMonth[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(stepMonth(current, -i));
  }
  return months;
}

const faYearFormatter = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function jalaliMonthLabel(year: number, month: number): string {
  return `${JALALI_MONTH_NAMES[month - 1]} ${faYearFormatter.format(year)}`;
}

export interface MonthlyPoint {
  key: string;
  year: number;
  month: number;
  /** Month name in Persian, e.g. "آذر". */
  name: string;
  /** Month name + Jalali year, e.g. "آذر ۱۴۰۵". */
  label: string;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  factorCount: number;
  medicineBilled: number;
  cosmeticsBilled: number;
  medicinePaid: number;
  cosmeticsPaid: number;
}

/** Buckets factors into the last `monthsCount` Jalali months. */
export function buildMonthlySeries(
  factors: FactorComputed[],
  scope: StatsScope,
  monthsCount: number
): MonthlyPoint[] {
  const months = recentJalaliMonths(monthsCount);
  const byKey = new Map<string, MonthlyPoint>();
  const series: MonthlyPoint[] = months.map(({ year, month }) => {
    const key = monthKey(year, month);
    const point: MonthlyPoint = {
      key,
      year,
      month,
      name: JALALI_MONTH_NAMES[month - 1],
      label: jalaliMonthLabel(year, month),
      totalBilled: 0,
      totalPaid: 0,
      totalRemaining: 0,
      factorCount: 0,
      medicineBilled: 0,
      cosmeticsBilled: 0,
      medicinePaid: 0,
      cosmeticsPaid: 0,
    };
    byKey.set(key, point);
    return point;
  });

  for (const f of factors) {
    if (scope !== 'all' && f.department !== scope) continue;
    const jm = toJalaliMonth(f.date);
    if (!jm) continue;
    const point = byKey.get(monthKey(jm.year, jm.month));
    if (!point) continue;

    point.totalBilled += f.totalAmount;
    point.totalPaid += f.paidAmount;
    point.totalRemaining += f.remainingAmount;
    point.factorCount += 1;
    if (f.department === 'medicine') {
      point.medicineBilled += f.totalAmount;
      point.medicinePaid += f.paidAmount;
    } else {
      point.cosmeticsBilled += f.totalAmount;
      point.cosmeticsPaid += f.paidAmount;
    }
  }

  for (const p of series) {
    p.totalBilled = roundCurrency(p.totalBilled);
    p.totalPaid = roundCurrency(p.totalPaid);
    p.totalRemaining = roundCurrency(p.totalRemaining);
    p.medicineBilled = roundCurrency(p.medicineBilled);
    p.cosmeticsBilled = roundCurrency(p.cosmeticsBilled);
    p.medicinePaid = roundCurrency(p.medicinePaid);
    p.cosmeticsPaid = roundCurrency(p.cosmeticsPaid);
  }

  return series;
}

export interface CompanyStatRow {
  companyId: string;
  name: string;
  department: DepartmentId;
  role: CompanyRole;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  /** Remaining amount on factors where the store owes the supplier. */
  weOweRemaining: number;
  /** Remaining amount on factors where the supplier owes the store. */
  theyOweRemaining: number;
  factorCount: number;
  settledCount: number;
  lastFactorDate: string;
  /** Percentage of the scope's total billed amount (0..100). */
  sharePct: number;
  paidPct: number;
  /** Percentage of total "we owe" debt (0..100). */
  debtSharePct: number;
  /** Percentage of total "they owe" amount (0..100). */
  receivableSharePct: number;
}

export interface StatusStat {
  status: FactorStatus;
  label: string;
  count: number;
  amount: number;
  sharePct: number;
}

export interface MethodStat {
  method: PaymentMethod;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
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
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  overpaidAmount: number;
  status: FactorStatus;
  direction: FactorDirection;
  sharePct: number;
}

/** All factor rows whose Jalali month matches `key`, newest first. */
export function factorRowsInMonth(rows: FactorStatRow[], key: string): FactorStatRow[] {
  return rows
    .filter((row) => jalaliMonthKey(row.date) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || b.totalAmount - a.totalAmount);
}

export interface AnalyticsStats {
  scope: StatsScope;
  monthsCount: number;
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
  monthlySeries: MonthlyPoint[];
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

/**
 * Aggregates factors for the stats dashboard across both departments ('all')
 * or a single department.
 */
export function computeAnalytics(
  companies: Company[],
  computedFactors: FactorComputed[],
  scope: StatsScope,
  monthsCount = 6
): AnalyticsStats {
  const scopedCompanies = companies.filter((c) => scope === 'all' || c.department === scope);
  const scopedFactors = computedFactors.filter((f) => scope === 'all' || f.department === scope);
  const companyById = new Map(companies.map((c) => [c.id, c]));

  let totalBilled = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let weOweRemaining = 0;
  let theyOweRemaining = 0;
  let paymentCount = 0;
  let paymentTotal = 0;

  const statusAcc = new Map<FactorStatus, { count: number; amount: number }>();
  const methodAcc = new Map<PaymentMethod, { amount: number; count: number }>();
  const byCompany = new Map<string, FactorComputed[]>();

  for (const f of scopedFactors) {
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

    for (const p of f.payments) {
      paymentCount += 1;
      paymentTotal += p.amount;
      const methodEntry = methodAcc.get(p.method) ?? { amount: 0, count: 0 };
      methodEntry.amount += p.amount;
      methodEntry.count += 1;
      methodAcc.set(p.method, methodEntry);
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
    (a, b) => b.totalBilled - a.totalBilled || a.name.localeCompare(b.name, 'fa')
  );
  const debtors = companyRows
    .filter((r) => r.weOweRemaining > 0.005)
    .sort(
      (a, b) => b.weOweRemaining - a.weOweRemaining || a.name.localeCompare(b.name, 'fa')
    );
  const creditors = companyRows
    .filter((r) => r.theyOweRemaining > 0.005)
    .sort(
      (a, b) => b.theyOweRemaining - a.theyOweRemaining || a.name.localeCompare(b.name, 'fa')
    );

  for (const r of debtors) {
    r.debtSharePct = weOweRemaining > 0 ? (r.weOweRemaining / weOweRemaining) * 100 : 0;
  }
  for (const r of creditors) {
    r.receivableSharePct = theyOweRemaining > 0 ? (r.theyOweRemaining / theyOweRemaining) * 100 : 0;
  }

  const monthlySeries = buildMonthlySeries(scopedFactors, scope, monthsCount);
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
  for (const f of scopedFactors) {
    if (!f.date) continue;
    if (!firstFactorDate || f.date < firstFactorDate) firstFactorDate = f.date;
    if (!lastFactorDate || f.date > lastFactorDate) lastFactorDate = f.date;
  }

  const topFactors: FactorStatRow[] = [...scopedFactors]
    .sort((a, b) => b.totalAmount - a.totalAmount || b.date.localeCompare(a.date))
    .map((f) => {
      const c = companyById.get(f.companyId);
      return {
        id: f.id,
        serialNumber: f.serialNumber,
        factorNumber: f.factorNumber,
        companyId: f.companyId,
        companyName: c?.name ?? 'شرکت حذف‌شده',
        department: c?.department ?? f.department,
        date: f.date,
        totalAmount: f.totalAmount,
        paidAmount: f.paidAmount,
        remainingAmount: f.remainingAmount,
        overpaidAmount: f.overpaidAmount,
        status: f.status,
        direction: f.direction,
        sharePct: totalBilled > 0 ? (f.totalAmount / totalBilled) * 100 : 0,
      };
    });

  const statusBreakdown: StatusStat[] = STATUS_ORDER.map((status) => {
    const entry = statusAcc.get(status) ?? { count: 0, amount: 0 };
    return {
      status,
      label: STATUS_LABELS[status],
      count: entry.count,
      amount: roundCurrency(entry.amount),
      sharePct: totalBilled > 0 ? (entry.amount / totalBilled) * 100 : 0,
    };
  });

  const paymentMethods: MethodStat[] = PAYMENT_METHODS.filter(
    (method) => (methodAcc.get(method)?.count ?? 0) > 0
  )
    .map((method) => {
      const entry = methodAcc.get(method) ?? { amount: 0, count: 0 };
      return {
        method,
        label: PAYMENT_METHOD_LABELS[method],
        amount: roundCurrency(entry.amount),
        count: entry.count,
        sharePct: paymentTotal > 0 ? (entry.amount / paymentTotal) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const allBilled = roundCurrency(
    computedFactors.reduce((sum, f) => sum + f.totalAmount, 0)
  );
  const departmentIds: DepartmentId[] = ['medicine', 'cosmetics'];
  const departmentBreakdown: DeptStat[] = departmentIds.map((department) => {
    const list = computedFactors.filter((f) => f.department === department);
    const billed = roundCurrency(list.reduce((sum, f) => sum + f.totalAmount, 0));
    const paid = roundCurrency(list.reduce((sum, f) => sum + f.paidAmount, 0));
    const remaining = roundCurrency(list.reduce((sum, f) => sum + f.remainingAmount, 0));
    return {
      department,
      name: DEPARTMENTS[department].name,
      shortName: DEPARTMENTS[department].shortName,
      totalBilled: billed,
      totalPaid: paid,
      totalRemaining: remaining,
      factorCount: list.length,
      companyCount: companies.filter((c) => c.department === department).length,
      sharePct: allBilled > 0 ? (billed / allBilled) * 100 : 0,
      paidPct: billed > 0 ? Math.min(100, (paid / billed) * 100) : 0,
    };
  });

  return {
    scope,
    monthsCount,
    companyCount: scopedCompanies.length,
    activeCompanyCount: companyRows.length,
    settledCompanies: companyRows.filter(
      (r) => r.weOweRemaining <= 0.005 && r.theyOweRemaining <= 0.005
    ).length,
    indebtedCompanies: debtors.length,
    factorCount: scopedFactors.length,
    totalBilled,
    totalPaid,
    totalRemaining,
    weOweRemaining,
    theyOweRemaining,
    paidPct,
    remainingPct,
    paymentCount,
    paymentTotal,
    avgFactor: scopedFactors.length > 0 ? roundCurrency(totalBilled / scopedFactors.length) : 0,
    avgMonthly,
    momChangePct,
    firstFactorDate,
    lastFactorDate,
    monthlySeries,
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
  monthsCount: number;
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
  monthlySeries: MonthlyPoint[];
  statusBreakdown: StatusStat[];
  paymentMethods: MethodStat[];
  topFactors: FactorStatRow[];
  largestFactor: FactorStatRow | null;
  settledCount: number;
  partialCount: number;
  unpaidCount: number;
}

/** Aggregates all factors belonging to a single company/person. */
export function computeCompanyAnalytics(
  company: CompanyComputed,
  factors: FactorComputed[],
  monthsCount = 6
): CompanyAnalytics {
  let totalBilled = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let weOweRemaining = 0;
  let theyOweRemaining = 0;
  let paymentCount = 0;
  let paymentTotal = 0;

  const statusAcc = new Map<FactorStatus, { count: number; amount: number }>();
  const methodAcc = new Map<PaymentMethod, { amount: number; count: number }>();

  for (const f of factors) {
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
      const methodEntry = methodAcc.get(p.method) ?? { amount: 0, count: 0 };
      methodEntry.amount += p.amount;
      methodEntry.count += 1;
      methodAcc.set(p.method, methodEntry);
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

  const sortedDates = factors
    .map((f) => f.date)
    .filter(Boolean)
    .sort();
  const firstFactorDate = sortedDates[0] ?? '';
  const lastFactorDate = sortedDates[sortedDates.length - 1] ?? '';

  const monthlySeries = buildMonthlySeries(factors, company.department, monthsCount);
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

  const topFactors: FactorStatRow[] = [...factors]
    .sort((a, b) => b.totalAmount - a.totalAmount || b.date.localeCompare(a.date))
    .map((f) => ({
      id: f.id,
      serialNumber: f.serialNumber,
      factorNumber: f.factorNumber,
      companyId: company.id,
      companyName: company.name,
      department: company.department,
      date: f.date,
      totalAmount: f.totalAmount,
      paidAmount: f.paidAmount,
      remainingAmount: f.remainingAmount,
      overpaidAmount: f.overpaidAmount,
      status: f.status,
      direction: f.direction,
      sharePct: totalBilled > 0 ? (f.totalAmount / totalBilled) * 100 : 0,
    }));

  const statusBreakdown: StatusStat[] = STATUS_ORDER.map((status) => {
    const entry = statusAcc.get(status) ?? { count: 0, amount: 0 };
    return {
      status,
      label: STATUS_LABELS[status],
      count: entry.count,
      amount: roundCurrency(entry.amount),
      sharePct: totalBilled > 0 ? (entry.amount / totalBilled) * 100 : 0,
    };
  });

  const paymentMethods: MethodStat[] = PAYMENT_METHODS.filter(
    (method) => (methodAcc.get(method)?.count ?? 0) > 0
  )
    .map((method) => {
      const entry = methodAcc.get(method) ?? { amount: 0, count: 0 };
      return {
        method,
        label: PAYMENT_METHOD_LABELS[method],
        amount: roundCurrency(entry.amount),
        count: entry.count,
        sharePct: paymentTotal > 0 ? (entry.amount / paymentTotal) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    companyId: company.id,
    monthsCount,
    factorCount: factors.length,
    totalBilled,
    totalPaid,
    totalRemaining,
    weOweRemaining,
    theyOweRemaining,
    paidPct,
    remainingPct,
    paymentCount,
    paymentTotal,
    avgFactor: factors.length > 0 ? roundCurrency(totalBilled / factors.length) : 0,
    avgMonthly,
    momChangePct,
    firstFactorDate,
    lastFactorDate,
    monthlySeries,
    statusBreakdown,
    paymentMethods,
    topFactors,
    largestFactor: topFactors[0] ?? null,
    settledCount: statusAcc.get('settled')?.count ?? 0,
    partialCount: statusAcc.get('partial')?.count ?? 0,
    unpaidCount: statusAcc.get('unpaid')?.count ?? 0,
  };
}
