import type {
  FactorBalanceState,
  FactorComputed,
  FactorDirection,
  FactorSortMode,
  FactorStatus,
} from '../types';
import { getFactorBalanceState } from './compute';
import { normalizeDigits } from './format';
import { tr, type AppLang } from './i18n';

export interface FactorFilterState {
  search: string;
  status: FactorStatus | 'all';
  balanceState: FactorBalanceState | 'all';
  companyId: string | 'all';
  receiptOnly: boolean;
  overpaidOnly: boolean;
  noPaymentsOnly: boolean;
  sortMode: FactorSortMode;
}

export function defaultFactorFilterState(
  sortMode: FactorSortMode = 'date_desc'
): FactorFilterState {
  return {
    search: '',
    status: 'all',
    balanceState: 'all',
    companyId: 'all',
    receiptOnly: false,
    overpaidOnly: false,
    noPaymentsOnly: false,
    sortMode,
  };
}

export function clearFactorFilters(prev: FactorFilterState): FactorFilterState {
  return {
    ...defaultFactorFilterState(prev.sortMode),
  };
}

export function hasActiveFactorFilters(state: FactorFilterState): boolean {
  return (
    state.search.trim().length > 0 ||
    state.status !== 'all' ||
    state.balanceState !== 'all' ||
    state.companyId !== 'all' ||
    state.receiptOnly ||
    state.overpaidOnly ||
    state.noPaymentsOnly
  );
}

export interface FilterableFactorLike {
  id: string;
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
  payments?: unknown[];
}

function getPaymentCount(f: FilterableFactorLike): number {
  if (typeof f.paymentCount === 'number') return f.paymentCount;
  if (Array.isArray(f.payments)) return f.payments.length;
  return f.paidAmount > 0 ? 1 : 0;
}

export function matchesFactorFilter(
  factor: FilterableFactorLike,
  state: FactorFilterState,
  companyName = ''
): boolean {
  if (state.companyId !== 'all' && factor.companyId !== state.companyId) return false;
  if (state.status !== 'all' && factor.status !== state.status) return false;
  if (state.balanceState !== 'all' && getFactorBalanceState(factor) !== state.balanceState) {
    return false;
  }
  if (state.receiptOnly && !factor.hasReceipt) return false;
  if (state.overpaidOnly && factor.overpaidAmount <= 0.005) return false;
  if (state.noPaymentsOnly && getPaymentCount(factor) > 0) return false;

  const rawQuery = normalizeDigits(state.search.trim()).toLowerCase();
  if (!rawQuery) return true;

  // Treat "فاکتور ۳" / "شماره 3" / "factor 3" / "#3" as direct sequential-number lookup.
  const serialQuery = /^(?:#|فاکتور|شماره|factor|inv\.?)?\s*(\d+)$/i.exec(rawQuery);
  if (serialQuery && String(factor.serialNumber) === serialQuery[1]) return true;

  const haystack = normalizeDigits(
    `${factor.serialNumber} #${factor.serialNumber} ${factor.factorNumber} ${companyName} ${factor.items} ${factor.notes} ${factor.date}`
  ).toLowerCase();
  return haystack.includes(rawQuery);
}

export interface FactorFilterCounts {
  all: number;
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
}

export function computeFactorFilterCounts(factors: FilterableFactorLike[]): FactorFilterCounts {
  const counts: FactorFilterCounts = {
    all: factors.length,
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
  };

  for (const f of factors) {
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
  }

  return counts;
}

export function sortComputedFactors(
  factors: FactorComputed[],
  mode: FactorSortMode,
  companyNameById?: Map<string, string>,
  lang: AppLang = 'fa'
): FactorComputed[] {
  const locale = lang === 'en' ? 'en' : 'fa';
  return factors.slice().sort((a, b) => {
    switch (mode) {
      case 'date_desc': {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
      }
      case 'date_asc': {
        const cmp = a.date.localeCompare(b.date);
        return cmp !== 0 ? cmp : a.serialNumber - b.serialNumber;
      }
      case 'amount_desc':
        return b.totalAmount - a.totalAmount || b.date.localeCompare(a.date);
      case 'amount_asc':
        return a.totalAmount - b.totalAmount || b.date.localeCompare(a.date);
      case 'remaining_desc':
        return b.remainingAmount - a.remainingAmount || b.date.localeCompare(a.date);
      case 'paid_desc':
        return b.paidAmount - a.paidAmount || b.date.localeCompare(a.date);
      case 'serial_desc':
        return b.serialNumber - a.serialNumber;
      case 'company_asc': {
        const nameA = companyNameById?.get(a.companyId) ?? '';
        const nameB = companyNameById?.get(b.companyId) ?? '';
        return nameA.localeCompare(nameB, locale) || b.date.localeCompare(a.date);
      }
    }
  });
}

export function getFactorSortOptions(
  lang: AppLang,
  includeCompany = false
): Array<{ value: FactorSortMode; label: string }> {
  const options: Array<{ value: FactorSortMode; label: string }> = [
    { value: 'date_desc', label: tr('جدیدترین تاریخ', 'Newest Date', lang) },
    { value: 'date_asc', label: tr('قدیمی‌ترین تاریخ', 'Oldest Date', lang) },
    { value: 'amount_desc', label: tr('بیشترین مبلغ', 'Highest Total', lang) },
    { value: 'amount_asc', label: tr('کمترین مبلغ', 'Lowest Total', lang) },
    { value: 'remaining_desc', label: tr('بیشترین باقیمانده', 'Highest Remaining', lang) },
    { value: 'paid_desc', label: tr('بیشترین پرداختی', 'Highest Paid', lang) },
    { value: 'serial_desc', label: tr('جدیدترین شماره ترتیبی', 'Highest Serial #', lang) },
  ];
  if (includeCompany) {
    options.push({ value: 'company_asc', label: tr('نام شرکت / شخص', 'Company (A–Z)', lang) });
  }
  return options;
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
