import type { FactorComputed } from '../types';
import { normalizeDigits } from './format';

export function normalizeInvoiceId(raw: string): string {
  return normalizeDigits(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

export interface DuplicateMatch {
  factor: FactorComputed;
  reasons: Array<'factorNumber' | 'sameAmountAndDate' | 'sameAmountAndCompany'>;
}

/**
 * Detects existing factors that look identical or very similar to a candidate factor:
 * - Exact same normalized printed factor/invoice number (strongest signal)
 * - Same company + same date + same total amount
 * - Same company + same total amount (when > 0)
 */
export function findSimilarFactors(
  candidate: {
    factorNumber: string;
    date: string;
    totalAmount: number;
    companyId?: string;
  },
  existingFactors: FactorComputed[],
  excludeId?: string
): DuplicateMatch[] {
  const normInv = normalizeInvoiceId(candidate.factorNumber);
  const amount = Math.round(Number(candidate.totalAmount) || 0);
  const date = (candidate.date || '').trim();
  const companyId = candidate.companyId;

  const matches: DuplicateMatch[] = [];

  for (const f of existingFactors) {
    if (excludeId && f.id === excludeId) continue;
    const reasons: DuplicateMatch['reasons'] = [];
    const existingInv = normalizeInvoiceId(f.factorNumber);

    if (normInv && existingInv && normInv === existingInv) {
      reasons.push('factorNumber');
    }

    const sameCompany = !companyId || f.companyId === companyId;
    const sameAmount = amount > 0 && Math.round(f.totalAmount) === amount;
    const sameDate = Boolean(date) && f.date === date;

    if (sameCompany && sameAmount && sameDate) {
      reasons.push('sameAmountAndDate');
    } else if (sameCompany && sameAmount && !normInv) {
      reasons.push('sameAmountAndCompany');
    }

    if (reasons.length > 0) {
      matches.push({ factor: f, reasons });
    }
  }

  return matches.sort((a, b) => b.reasons.length - a.reasons.length || b.factor.serialNumber - a.factor.serialNumber);
}

/**
 * Returns the set of factor IDs that share a printed invoice number with another factor,
 * or share the same company + date + total amount (when > 0).
 */
export function buildDuplicateFactorIds(factors: FactorComputed[]): Set<string> {
  const byInv = new Map<string, string[]>();
  const bySig = new Map<string, string[]>();

  for (const f of factors) {
    const inv = normalizeInvoiceId(f.factorNumber);
    if (inv) {
      const list = byInv.get(inv);
      if (list) list.push(f.id);
      else byInv.set(inv, [f.id]);
    }
    const amt = Math.round(f.totalAmount);
    if (amt > 0 && f.date) {
      const sig = `${f.companyId}|${f.date}|${amt}`;
      const list = bySig.get(sig);
      if (list) list.push(f.id);
      else bySig.set(sig, [f.id]);
    }
  }

  const dups = new Set<string>();
  for (const list of byInv.values()) {
    if (list.length > 1) for (const id of list) dups.add(id);
  }
  for (const list of bySig.values()) {
    if (list.length > 1) for (const id of list) dups.add(id);
  }
  return dups;
}
