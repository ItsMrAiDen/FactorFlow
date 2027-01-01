import type { Factor, Payment, StoreSnapshot } from '../types';

function isValidSerial(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Highest sequential number currently in use (0 when empty). */
export function getMaxSerialNumber(items: Array<{ serialNumber?: number }>): number {
  let max = 0;
  for (const item of items) {
    const serial: unknown = item.serialNumber;
    if (isValidSerial(serial) && serial > max) max = serial;
  }
  return max;
}

/** Next sequential number for a new record: first = 1, next = 2, ... */
export function getNextSerialNumber(items: Array<{ serialNumber?: number }>): number {
  return getMaxSerialNumber(items) + 1;
}

export const getMaxPaymentSerialNumber = getMaxSerialNumber;
export const getNextPaymentSerialNumber = getNextSerialNumber;

export interface NormalizeSerialsResult<T> {
  items: T[];
  changed: boolean;
  updated: T[];
}

function normalizeSerials<T extends { id: string; createdAt?: string; serialNumber?: number }>(
  records: T[]
): NormalizeSerialsResult<T> {
  let next = 0;
  for (const item of records) {
    const serial: unknown = item.serialNumber;
    if (isValidSerial(serial) && serial > next) {
      next = serial;
    }
  }

  const ordered = [...records].sort((a, b) => {
    const byCreated = (a.createdAt || '').localeCompare(b.createdAt || '');
    return byCreated !== 0 ? byCreated : a.id.localeCompare(b.id);
  });

  const claimed = new Set<number>();
  const updatedById = new Map<string, T>();
  for (const item of ordered) {
    const serial: unknown = item.serialNumber;
    if (isValidSerial(serial) && !claimed.has(serial)) {
      claimed.add(serial);
      continue;
    }
    next += 1;
    claimed.add(next);
    updatedById.set(item.id, { ...item, serialNumber: next });
  }

  if (updatedById.size === 0) {
    return { items: records, changed: false, updated: [] };
  }

  const updated: T[] = [];
  const normalized = records.map((item) => {
    const replacement = updatedById.get(item.id);
    if (!replacement) return item;
    updated.push(replacement);
    return replacement;
  });
  return { items: normalized, changed: true, updated };
}

/**
 * Guarantees every factor has a positive, unique sequential number.
 */
export function normalizeFactorSerials<T extends Factor>(factors: T[]) {
  const res = normalizeSerials(factors);
  return { factors: res.items, changed: res.changed, updated: res.updated };
}

/**
 * Guarantees every settlement payment has a positive, unique sequential number.
 */
export function normalizePaymentSerials<T extends Payment>(payments: T[]) {
  const res = normalizeSerials(payments);
  return { payments: res.items, changed: res.changed, updated: res.updated };
}

/** Returns the snapshot with every factor and payment guaranteed a unique sequential number. */
export function withFactorSerials(snapshot: StoreSnapshot): StoreSnapshot {
  const fRes = normalizeFactorSerials(snapshot.factors);
  const pRes = normalizePaymentSerials(snapshot.payments);
  if (!fRes.changed && !pRes.changed) return snapshot;
  return {
    ...snapshot,
    factors: fRes.factors,
    payments: pRes.payments,
  };
}
