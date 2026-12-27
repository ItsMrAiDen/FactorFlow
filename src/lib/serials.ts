import type { Factor, StoreSnapshot } from '../types';

function isValidSerial(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Highest sequential factor number currently in use (0 when there are no factors). */
export function getMaxSerialNumber(factors: Array<Pick<Factor, 'serialNumber'>>): number {
  let max = 0;
  for (const f of factors) {
    const serial: unknown = f.serialNumber;
    if (isValidSerial(serial) && serial > max) max = serial;
  }
  return max;
}

/** Next sequential number for a new factor: first factor = 1, next = 2, ... */
export function getNextSerialNumber(factors: Array<Pick<Factor, 'serialNumber'>>): number {
  return getMaxSerialNumber(factors) + 1;
}

export interface NormalizeSerialsResult<T extends Factor> {
  factors: T[];
  changed: boolean;
  /** Only the factors whose serialNumber was added or repaired. */
  updated: T[];
}

/**
 * Guarantees every factor has a positive, unique sequential number.
 * - Existing valid, non-duplicate numbers are kept untouched.
 * - Legacy factors without a number (or with duplicate numbers) receive the
 *   next free numbers in creation order, so upgrading an existing store never
 *   renumbers factors the user already knows.
 */
export function normalizeFactorSerials<T extends Factor>(factors: T[]): NormalizeSerialsResult<T> {
  const seen = new Set<number>();
  let next = 0;
  for (const f of factors) {
    const serial: unknown = f.serialNumber;
    if (isValidSerial(serial)) {
      seen.add(serial);
      if (serial > next) next = serial;
    }
  }

  const ordered = [...factors].sort((a, b) => {
    const byCreated = (a.createdAt || '').localeCompare(b.createdAt || '');
    return byCreated !== 0 ? byCreated : a.id.localeCompare(b.id);
  });

  const claimed = new Set<number>();
  const updatedById = new Map<string, T>();
  for (const f of ordered) {
    const serial: unknown = f.serialNumber;
    if (isValidSerial(serial) && !claimed.has(serial)) {
      claimed.add(serial);
      continue;
    }
    // Missing or duplicate number: take the next number above the current max.
    next += 1;
    claimed.add(next);
    updatedById.set(f.id, { ...f, serialNumber: next });
  }

  if (updatedById.size === 0) {
    return { factors, changed: false, updated: [] };
  }

  const updated: T[] = [];
  const normalized = factors.map((f) => {
    const replacement = updatedById.get(f.id);
    if (!replacement) return f;
    updated.push(replacement);
    return replacement;
  });
  return { factors: normalized, changed: true, updated };
}

/** Returns the snapshot with every factor guaranteed a unique sequential number. */
export function withFactorSerials(snapshot: StoreSnapshot): StoreSnapshot {
  const { factors, changed } = normalizeFactorSerials(snapshot.factors);
  return changed ? { ...snapshot, factors } : snapshot;
}
