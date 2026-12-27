import type {
  Company,
  CompanyComputed,
  DepartmentId,
  DepartmentSummary,
  Factor,
  FactorBalanceState,
  FactorComputed,
  FactorStatus,
  Payment,
} from '../types';
import { getLang } from './i18n';
import { roundCurrency } from './format';

/** Effective balance state of a factor after applying its payments. */
export function getFactorBalanceState(
  f: Pick<FactorComputed, 'direction' | 'overpaidAmount' | 'remainingAmount' | 'status'>
): FactorBalanceState {
  if (f.overpaidAmount > 0.005) {
    return f.direction === 'we_owe' ? 'overpaid_we_are_owed' : 'overpaid_we_owe';
  }
  if (f.status === 'settled' || f.remainingAmount <= 0.005) return 'settled';
  return f.direction;
}

/**
 * Direction-aware open balances of a factor:
 * - `weOwe`: what the store still owes the supplier (including excess received from them)
 * - `theyOwe`: what the supplier still owes the store (including our overpayments)
 */
export function getFactorBalances(
  f: Pick<FactorComputed, 'direction' | 'overpaidAmount' | 'remainingAmount' | 'status'>
): { weOwe: number; theyOwe: number } {
  const state = getFactorBalanceState(f);
  if (state === 'overpaid_we_are_owed') return { weOwe: 0, theyOwe: f.overpaidAmount };
  if (state === 'overpaid_we_owe') return { weOwe: f.overpaidAmount, theyOwe: 0 };
  if (state === 'we_owe') return { weOwe: f.remainingAmount, theyOwe: 0 };
  if (state === 'they_owe') return { weOwe: 0, theyOwe: f.remainingAmount };
  return { weOwe: 0, theyOwe: 0 };
}

export function computeFactors(factors: Factor[], payments: Payment[]): FactorComputed[] {
  const paymentsByFactor = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = paymentsByFactor.get(p.factorId);
    if (list) {
      list.push(p);
    } else {
      paymentsByFactor.set(p.factorId, [p]);
    }
  }

  return factors.map((f) => {
    const list = (paymentsByFactor.get(f.id) ?? []).slice().sort((a, b) => {
      const cmp = b.datePaid.localeCompare(a.datePaid);
      return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
    });
    const paidAmount = roundCurrency(list.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    const total = roundCurrency(Number(f.totalAmount) || 0);
    const remainingAmount = roundCurrency(Math.max(0, total - paidAmount));
    const overpaidAmount = roundCurrency(Math.max(0, paidAmount - total));
    let status: FactorStatus = 'unpaid';
    if (remainingAmount <= 0.005 && (total > 0 || paidAmount > 0)) {
      status = 'settled';
    } else if (paidAmount > 0) {
      status = 'partial';
    } else if (total === 0) {
      status = 'settled';
    }
    return {
      ...f,
      totalAmount: total,
      paidAmount,
      remainingAmount,
      overpaidAmount,
      status,
      payments: list,
    };
  });
}

export function computeCompanies(
  companies: Company[],
  computedFactors: FactorComputed[],
  department: DepartmentId
): CompanyComputed[] {
  const byCompany = new Map<string, FactorComputed[]>();
  for (const f of computedFactors) {
    if (f.department !== department) continue;
    const list = byCompany.get(f.companyId);
    if (list) list.push(f);
    else byCompany.set(f.companyId, [f]);
  }

  return companies
    .filter((c) => c.department === department)
    .map((c) => {
      const list = byCompany.get(c.id) ?? [];
      const totalBilled = roundCurrency(list.reduce((sum, f) => sum + f.totalAmount, 0));
      const totalPaid = roundCurrency(list.reduce((sum, f) => sum + f.paidAmount, 0));
      const totalRemaining = roundCurrency(list.reduce((sum, f) => sum + f.remainingAmount, 0));
      const totalOverpaid = roundCurrency(list.reduce((sum, f) => sum + f.overpaidAmount, 0));
      const settledCount = list.filter((f) => f.status === 'settled').length;
      const unsettledCount = list.length - settledCount;

      let status: FactorStatus | 'empty' = 'empty';
      if (list.length > 0) {
        if (totalRemaining <= 0.005) status = 'settled';
        else if (totalPaid > 0) status = 'partial';
        else status = 'unpaid';
      }

      return {
        ...c,
        factorCount: list.length,
        totalBilled,
        totalPaid,
        totalRemaining,
        totalOverpaid,
        settledCount,
        unsettledCount,
        status,
      };
    })
    .sort(
      (a, b) =>
        b.totalRemaining - a.totalRemaining ||
        a.name.localeCompare(b.name, getLang() === 'en' ? 'en' : 'fa')
    );
}

export function computeDepartmentSummary(
  companies: Company[],
  computedFactors: FactorComputed[],
  department: DepartmentId
): DepartmentSummary {
  const companyCount = companies.filter((c) => c.department === department).length;
  const deptFactors = computedFactors.filter((f) => f.department === department);
  const totalBilled = roundCurrency(deptFactors.reduce((sum, f) => sum + f.totalAmount, 0));
  const totalPaid = roundCurrency(deptFactors.reduce((sum, f) => sum + f.paidAmount, 0));
  const totalRemaining = roundCurrency(deptFactors.reduce((sum, f) => sum + f.remainingAmount, 0));
  return {
    department,
    companyCount,
    factorCount: deptFactors.length,
    totalBilled,
    totalPaid,
    totalRemaining,
  };
}
