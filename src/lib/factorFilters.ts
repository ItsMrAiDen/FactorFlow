import type {
  DepartmentId,
  FactorBalanceState,
  FactorComputed,
  FactorDirection,
  FactorSortMode,
  FactorStatus,
  Payment,
  PaymentMethod,
} from '../types';
import { getFactorBalanceState } from './compute';
import { formatDateJalali, normalizeDigits } from './format';
import { tr, type AppLang } from './i18n';

export interface FactorFilterState {
  search: string;
  department: DepartmentId | 'all';
  status: FactorStatus | 'all';
  balanceState: FactorBalanceState | 'all';
  companyId: string | 'all';
  paymentMethod: PaymentMethod | 'all';
  dateFrom: string; // ISO YYYY-MM-DD
  dateTo: string;   // ISO YYYY-MM-DD
  receiptOnly: boolean;
  overpaidOnly: boolean;
  noPaymentsOnly: boolean;
  hasNotesOnly: boolean;
  duplicatesOnly: boolean;
  sortMode: FactorSortMode;
}

export function defaultFactorFilterState(
  sortMode: FactorSortMode = 'factor_num_desc'
): FactorFilterState {
  return {
    search: '',
    department: 'all',
    status: 'all',
    balanceState: 'all',
    companyId: 'all',
    paymentMethod: 'all',
    dateFrom: '',
    dateTo: '',
    receiptOnly: false,
    overpaidOnly: false,
    noPaymentsOnly: false,
    hasNotesOnly: false,
    duplicatesOnly: false,
    sortMode,
  };
}

export function clearFactorFilters(prev: FactorFilterState): FactorFilterState {
  return defaultFactorFilterState(prev.sortMode);
}

export function hasActiveFactorFilters(state: FactorFilterState): boolean {
  return (
    state.search.trim().length > 0 ||
    state.department !== 'all' ||
    state.status !== 'all' ||
    state.balanceState !== 'all' ||
    state.companyId !== 'all' ||
    state.paymentMethod !== 'all' ||
    state.dateFrom.trim().length > 0 ||
    state.dateTo.trim().length > 0 ||
    state.receiptOnly ||
    state.overpaidOnly ||
    state.noPaymentsOnly ||
    state.hasNotesOnly ||
    state.duplicatesOnly
  );
}

export interface FilterableFactorLike {
  id: string;
  department: DepartmentId;
  companyId: string;
  serialNumber: number;
  factorNumber: string;
  date: string;
  items: string;
  notes: string;
  direction: FactorDirection;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  overpaidAmount: number;
  status: FactorStatus;
  hasReceipt: boolean;
  paymentCount?: number;
  payments?: Payment[];
}

function getPaymentCount(f: FilterableFactorLike): number {
  if (typeof f.paymentCount === 'number') return f.paymentCount;
  if (Array.isArray(f.payments)) return f.payments.length;
  return f.paidAmount > 0 ? 1 : 0;
}

export function matchesFactorFilter(
  factor: FilterableFactorLike,
  state: FactorFilterState,
  companyName = '',
  duplicateIds?: Set<string>
): boolean {
  if (state.department !== 'all' && factor.department !== state.department) return false;
  if (state.companyId !== 'all' && factor.companyId !== state.companyId) return false;
  if (state.status !== 'all' && factor.status !== state.status) return false;
  if (state.balanceState !== 'all' && getFactorBalanceState(factor) !== state.balanceState) {
    return false;
  }
  if (state.paymentMethod !== 'all') {
    const payments = Array.isArray(factor.payments) ? factor.payments : [];
    if (!payments.some((p) => p.method === state.paymentMethod)) return false;
  }
  if (state.dateFrom && factor.date < state.dateFrom) return false;
  if (state.dateTo && factor.date > state.dateTo) return false;
  if (state.receiptOnly && !factor.hasReceipt) return false;
  if (state.overpaidOnly && factor.overpaidAmount <= 0.005) return false;
  if (state.noPaymentsOnly && getPaymentCount(factor) > 0) return false;
  if (state.hasNotesOnly && !factor.notes.trim()) return false;
  if (state.duplicatesOnly && (!duplicateIds || !duplicateIds.has(factor.id))) return false;

  const rawQuery = normalizeDigits(state.search.trim()).toLowerCase();
  if (!rawQuery) return true;

  const serialQuery = /^(?:#|فاکتور|شماره|factor|inv\.?)?\s*(\d+)$/i.exec(rawQuery);
  if (serialQuery) {
    const qDigits = serialQuery[1];
    if (
      String(factor.serialNumber) === qDigits ||
      normalizeDigits(factor.factorNumber).includes(qDigits)
    ) {
      return true;
    }
  }

  const haystack = normalizeDigits(
    `${factor.serialNumber} #${factor.serialNumber} ${factor.factorNumber} ${companyName} ${factor.items} ${factor.notes} ${factor.date} ${formatDateJalali(factor.date)} ${Math.round(factor.totalAmount)}`
  ).toLowerCase();
  return haystack.includes(rawQuery);
}

export interface FactorFilterCounts {
  all: number;
  medicine: number;
  cosmetics: number;
  unpaid: number;
  partial: number;
  settled: number;
  we_owe: number;
  they_owe: number;
  balance_settled: number;
  overpaid_we_are_owed: number;
  overpaid_we_owe: number;
  hasReceipt: number;
  overpaid: number;
  noPayments: number;
  hasNotes: number;
  duplicates: number;
  methods: Record<PaymentMethod, number>;
}

export function computeFactorFilterCounts(
  factors: FilterableFactorLike[],
  duplicateIds?: Set<string>
): FactorFilterCounts {
  const counts: FactorFilterCounts = {
    all: factors.length,
    medicine: 0,
    cosmetics: 0,
    unpaid: 0,
    partial: 0,
    settled: 0,
    we_owe: 0,
    they_owe: 0,
    balance_settled: 0,
    overpaid_we_are_owed: 0,
    overpaid_we_owe: 0,
    hasReceipt: 0,
    overpaid: 0,
    noPayments: 0,
    hasNotes: 0,
    duplicates: 0,
    methods: {
      Cash: 0,
      'Bank Transfer': 0,
      Card: 0,
      Check: 0,
      Other: 0,
    },
  };

  for (const f of factors) {
    if (f.department === 'medicine') counts.medicine += 1;
    else counts.cosmetics += 1;

    if (f.status === 'unpaid') counts.unpaid += 1;
    else if (f.status === 'partial') counts.partial += 1;
    else counts.settled += 1;

    const state = getFactorBalanceState(f);
    if (state === 'we_owe') counts.we_owe += 1;
    else if (state === 'they_owe') counts.they_owe += 1;
    else if (state === 'settled') counts.balance_settled += 1;
    else if (state === 'overpaid_we_are_owed') counts.overpaid_we_are_owed += 1;
    else if (state === 'overpaid_we_owe') counts.overpaid_we_owe += 1;

    if (f.hasReceipt) counts.hasReceipt += 1;
    if (f.overpaidAmount > 0.005) counts.overpaid += 1;
    if (getPaymentCount(f) === 0) counts.noPayments += 1;
    if (f.notes.trim()) counts.hasNotes += 1;
    if (duplicateIds?.has(f.id)) counts.duplicates += 1;

    if (Array.isArray(f.payments) && f.payments.length > 0) {
      const seenMethods = new Set<PaymentMethod>();
      for (const p of f.payments) seenMethods.add(p.method);
      for (const m of seenMethods) counts.methods[m] += 1;
    }
  }

  return counts;
}

const naturalCollator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/**
 * Compares two printed invoice/factor numbers smartly:
 * - Numeric IDs like 80709, 80710, 80711 sort numerically (not lexicographically).
 * - Factors with an invoice number always sort before factors without one.
 */
export function compareFactorNumbers(
  aNum: string,
  bNum: string,
  dir: 'asc' | 'desc',
  aSerial = 0,
  bSerial = 0
): number {
  const cleanA = normalizeDigits(aNum || '').trim();
  const cleanB = normalizeDigits(bNum || '').trim();

  if (!cleanA && !cleanB) {
    return dir === 'asc' ? aSerial - bSerial : bSerial - aSerial;
  }
  if (!cleanA) return 1;
  if (!cleanB) return -1;

  const cmp = naturalCollator.compare(cleanA, cleanB);
  if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
  return dir === 'asc' ? aSerial - bSerial : bSerial - aSerial;
}

const STATUS_RANK: Record<FactorStatus, number> = {
  unpaid: 0,
  partial: 1,
  settled: 2,
};

const BALANCE_RANK: Record<FactorBalanceState, number> = {
  we_owe: 0,
  overpaid_we_owe: 1,
  they_owe: 2,
  overpaid_we_are_owed: 3,
  settled: 4,
};

export function sortComputedFactors(
  factors: FactorComputed[],
  mode: FactorSortMode,
  companyNameById?: Map<string, string>,
  lang: AppLang = 'fa'
): FactorComputed[] {
  const locale = lang === 'en' ? 'en' : 'fa';
  return factors.slice().sort((a, b) => {
    switch (mode) {
      case 'factor_num_desc':
        return compareFactorNumbers(a.factorNumber, b.factorNumber, 'desc', a.serialNumber, b.serialNumber);
      case 'factor_num_asc':
        return compareFactorNumbers(a.factorNumber, b.factorNumber, 'asc', a.serialNumber, b.serialNumber);
      case 'date_desc': {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0
          ? cmp
          : compareFactorNumbers(a.factorNumber, b.factorNumber, 'desc', a.serialNumber, b.serialNumber);
      }
      case 'date_asc': {
        const cmp = a.date.localeCompare(b.date);
        return cmp !== 0
          ? cmp
          : compareFactorNumbers(a.factorNumber, b.factorNumber, 'asc', a.serialNumber, b.serialNumber);
      }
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
      case 'company_asc': {
        const nameA = companyNameById?.get(a.companyId) ?? '';
        const nameB = companyNameById?.get(b.companyId) ?? '';
        return (
          nameA.localeCompare(nameB, locale) ||
          compareFactorNumbers(a.factorNumber, b.factorNumber, 'desc', a.serialNumber, b.serialNumber)
        );
      }
      case 'company_desc': {
        const nameA = companyNameById?.get(a.companyId) ?? '';
        const nameB = companyNameById?.get(b.companyId) ?? '';
        return (
          nameB.localeCompare(nameA, locale) ||
          compareFactorNumbers(a.factorNumber, b.factorNumber, 'desc', a.serialNumber, b.serialNumber)
        );
      }
      case 'status_asc':
        return STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.remainingAmount - a.remainingAmount;
      case 'direction_asc':
        return (
          BALANCE_RANK[getFactorBalanceState(a)] - BALANCE_RANK[getFactorBalanceState(b)] ||
          b.remainingAmount - a.remainingAmount
        );
    }
  });
}

export function getFactorSortOptions(
  lang: AppLang,
  includeCompany = false
): Array<{ value: FactorSortMode; label: string }> {
  const options: Array<{ value: FactorSortMode; label: string }> = [
    { value: 'factor_num_desc', label: tr('شماره فاکتور (نزولی)', 'Invoice # (High → Low)', lang) },
    { value: 'factor_num_asc', label: tr('شماره فاکتور (صعودی)', 'Invoice # (Low → High)', lang) },
    { value: 'date_desc', label: tr('جدیدترین تاریخ', 'Newest → Oldest', lang) },
    { value: 'date_asc', label: tr('قدیمی‌ترین تاریخ', 'Oldest → Newest', lang) },
    { value: 'amount_desc', label: tr('مبلغ (بیشترین → کمترین)', 'Total (High → Low)', lang) },
    { value: 'amount_asc', label: tr('مبلغ (کمترین → بیشترین)', 'Total (Low → High)', lang) },
    { value: 'remaining_desc', label: tr('باقیمانده (بیشترین → کمترین)', 'Remaining (High → Low)', lang) },
    { value: 'paid_desc', label: tr('پرداختی (بیشترین → کمترین)', 'Paid (High → Low)', lang) },
    { value: 'serial_desc', label: tr('ترتیب ثبت (جدید به قدیم)', 'Entry Order (Latest First)', lang) },
    { value: 'serial_asc', label: tr('ترتیب ثبت (قدیم به جدید)', 'Entry Order (First Entered)', lang) },
    { value: 'status_asc', label: tr('وضعیت تسویه', 'Status', lang) },
    { value: 'direction_asc', label: tr('جهت بدهی', 'Direction', lang) },
  ];
  if (includeCompany) {
    options.push({ value: 'company_asc', label: tr('نام شرکت (الف → ی)', 'Company (A → Z)', lang) });
  }
  return options;
}

export function toggleDepartmentFilter(
  current: DepartmentId | 'all',
  target: DepartmentId
): DepartmentId | 'all' {
  return current === target ? 'all' : target;
}

export function toggleStatusFilter(
  current: FactorStatus | 'all',
  target: FactorStatus
): FactorStatus | 'all' {
  return current === target ? 'all' : target;
}

export function toggleBalanceFilter(
  current: FactorBalanceState | 'all',
  target: FactorBalanceState
): FactorBalanceState | 'all' {
  return current === target ? 'all' : target;
}

export function toggleCompanyFilter(current: string | 'all', target: string): string | 'all' {
  return current === target ? 'all' : target;
}

export function togglePaymentMethodFilter(
  current: PaymentMethod | 'all',
  target: PaymentMethod
): PaymentMethod | 'all' {
  return current === target ? 'all' : target;
}

export type SortColumn =
  | 'factorNumber'
  | 'date'
  | 'company'
  | 'direction'
  | 'total'
  | 'paid'
  | 'remaining'
  | 'status';

export function nextSortModeForColumn(
  current: FactorSortMode,
  column: SortColumn
): FactorSortMode {
  switch (column) {
    case 'factorNumber':
      return current === 'factor_num_desc' ? 'factor_num_asc' : 'factor_num_desc';
    case 'date':
      return current === 'date_desc' ? 'date_asc' : 'date_desc';
    case 'company':
      return current === 'company_asc' ? 'company_desc' : 'company_asc';
    case 'total':
      return current === 'amount_desc' ? 'amount_asc' : 'amount_desc';
    case 'paid':
      return current === 'paid_desc' ? 'paid_asc' : 'paid_desc';
    case 'remaining':
      return current === 'remaining_desc' ? 'remaining_asc' : 'remaining_desc';
    case 'status':
      return 'status_asc';
    case 'direction':
      return 'direction_asc';
  }
}

export function getColumnSortDirection(
  current: FactorSortMode,
  column: SortColumn
): 'asc' | 'desc' | null {
  switch (column) {
    case 'factorNumber':
      return current === 'factor_num_asc' ? 'asc' : current === 'factor_num_desc' ? 'desc' : null;
    case 'date':
      return current === 'date_asc' ? 'asc' : current === 'date_desc' ? 'desc' : null;
    case 'company':
      return current === 'company_asc' ? 'asc' : current === 'company_desc' ? 'desc' : null;
    case 'total':
      return current === 'amount_asc' ? 'asc' : current === 'amount_desc' ? 'desc' : null;
    case 'paid':
      return current === 'paid_asc' ? 'asc' : current === 'paid_desc' ? 'desc' : null;
    case 'remaining':
      return current === 'remaining_asc' ? 'asc' : current === 'remaining_desc' ? 'desc' : null;
    case 'status':
      return current === 'status_asc' ? 'asc' : null;
    case 'direction':
      return current === 'direction_asc' ? 'asc' : null;
  }
}
