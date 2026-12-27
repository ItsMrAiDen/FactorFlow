import type {
  Company,
  Factor,
  Payment,
  ReceiptImage,
  StoreSnapshot,
} from '../types';
import { idbStore, type OutboxEntry } from './idbStore';
import { generateId } from './format';
import { getLang, tr } from './i18n';

export class CloudUnauthorizedError extends Error {
  constructor(message?: string) {
    super(
      message ??
        tr(
          'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.',
          'Your session has expired. Please sign in again.'
        )
    );
    this.name = 'CloudUnauthorizedError';
  }
}

let activeCloudUid: string | null = null;
let flushInFlight: Promise<boolean> | null = null;

export function setCloudUserScope(uid: string | null): void {
  activeCloudUid = uid;
}

function requireUid(): string {
  if (!activeCloudUid) {
    throw new Error(tr('ابتدا باید وارد حساب کاربری خود شوید.', 'Please sign in first.'));
  }
  return activeCloudUid;
}

async function getSnapshotOrEmpty(uid: string): Promise<StoreSnapshot> {
  const cached = await idbStore.getCloudSnapshot(uid);
  if (cached) {
    return {
      companies: cached.companies,
      factors: cached.factors,
      payments: cached.payments,
    };
  }
  return { companies: [], factors: [], payments: [] };
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    const copy = list.slice();
    copy[idx] = item;
    return copy;
  }
  return [...list, item];
}

async function pushOpsToServer(ops: Record<string, unknown>[]): Promise<void> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Lang': getLang(),
    },
    body: JSON.stringify({ ops }),
  });
  if (res.status === 401) {
    throw new CloudUnauthorizedError();
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      body.error || tr('خطا در همگام‌سازی با سرور.', 'Error syncing with server.')
    );
  }
}

/**
 * Flushes any queued offline operations for `uid` to `/api/sync`.
 * Returns `true` if all pending ops synced, `false` if offline/server unreachable.
 */
export async function flushCloudOutbox(uid: string): Promise<boolean> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = (async () => {
    const pending = await idbStore.listOutbox(uid);
    if (pending.length === 0) return true;
    try {
      await pushOpsToServer(pending.map((entry) => entry.op));
      await idbStore.removeOutboxEntries(pending.map((entry) => entry.id));
      return true;
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) throw err;
      // Offline or transient server failure: keep queued safely in IndexedDB.
      return false;
    }
  })().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

export async function getPendingSyncCount(uid: string): Promise<number> {
  const list = await idbStore.listOutbox(uid);
  return list.length;
}

async function queueAndTryFlush(uid: string, op: Record<string, unknown>): Promise<void> {
  const entry: OutboxEntry = {
    id: generateId('op'),
    uid,
    createdAt: new Date().toISOString(),
    op,
  };
  await idbStore.enqueueOutbox(entry);
  await flushCloudOutbox(uid);
}

export const cloudStore = {
  async loadFromCacheFirst(uid: string): Promise<StoreSnapshot> {
    return getSnapshotOrEmpty(uid);
  },

  async syncWithServer(uid: string): Promise<{ snapshot: StoreSnapshot; synced: boolean }> {
    const flushed = await flushCloudOutbox(uid);
    if (!flushed) {
      return { snapshot: await getSnapshotOrEmpty(uid), synced: false };
    }
    try {
      const res = await fetch('/api/sync', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'X-App-Lang': getLang() },
      });
      if (res.status === 401) {
        throw new CloudUnauthorizedError();
      }
      if (!res.ok) {
        return { snapshot: await getSnapshotOrEmpty(uid), synced: false };
      }
      const data = (await res.json()) as StoreSnapshot;
      const snapshot: StoreSnapshot = {
        companies: Array.isArray(data.companies) ? data.companies : [],
        factors: Array.isArray(data.factors) ? data.factors : [],
        payments: Array.isArray(data.payments) ? data.payments : [],
      };
      await idbStore.putCloudSnapshot(uid, snapshot);
      return { snapshot, synced: true };
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) throw err;
      return { snapshot: await getSnapshotOrEmpty(uid), synced: false };
    }
  },

  async loadAll(): Promise<StoreSnapshot> {
    const uid = requireUid();
    const { snapshot } = await this.syncWithServer(uid);
    return snapshot;
  },

  async saveCompany(company: Company): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    await idbStore.putCloudSnapshot(uid, {
      ...snap,
      companies: upsertById(snap.companies, company),
    });
    await queueAndTryFlush(uid, { type: 'save_company', company });
  },

  async deleteCompanyCascade(
    companyId: string,
    factorIds: string[],
    paymentIds: string[]
  ): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    const fSet = new Set(factorIds);
    const pSet = new Set(paymentIds);
    await idbStore.putCloudSnapshot(uid, {
      companies: snap.companies.filter((c) => c.id !== companyId),
      factors: snap.factors.filter((f) => !fSet.has(f.id)),
      payments: snap.payments.filter((p) => !pSet.has(p.id)),
    });
    for (const fid of factorIds) {
      await idbStore.deleteCloudReceipt(uid, fid);
    }
    await queueAndTryFlush(uid, {
      type: 'delete_company_cascade',
      companyId,
      factorIds,
      paymentIds,
    });
  },

  async saveFactor(
    factor: Factor,
    receipt?: ReceiptImage | null,
    removeReceipt?: boolean
  ): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    await idbStore.putCloudSnapshot(uid, {
      ...snap,
      factors: upsertById(snap.factors, factor),
    });
    if (receipt) {
      await idbStore.putCloudReceipt(uid, receipt);
    } else if (removeReceipt) {
      await idbStore.deleteCloudReceipt(uid, factor.id);
    }
    await queueAndTryFlush(uid, {
      type: 'save_factor',
      factor,
      receipt: receipt ?? null,
      removeReceipt: Boolean(removeReceipt),
    });
  },

  async deleteFactorCascade(factorId: string, paymentIds: string[]): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    const pSet = new Set(paymentIds);
    await idbStore.putCloudSnapshot(uid, {
      ...snap,
      factors: snap.factors.filter((f) => f.id !== factorId),
      payments: snap.payments.filter((p) => !pSet.has(p.id)),
    });
    await idbStore.deleteCloudReceipt(uid, factorId);
    await queueAndTryFlush(uid, {
      type: 'delete_factor_cascade',
      factorId,
      paymentIds,
    });
  },

  async savePayment(payment: Payment): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    await idbStore.putCloudSnapshot(uid, {
      ...snap,
      payments: upsertById(snap.payments, payment),
    });
    await queueAndTryFlush(uid, { type: 'save_payment', payment });
  },

  async deletePayment(paymentId: string): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    await idbStore.putCloudSnapshot(uid, {
      ...snap,
      payments: snap.payments.filter((p) => p.id !== paymentId),
    });
    await queueAndTryFlush(uid, { type: 'delete_payment', paymentId });
  },

  async getReceipt(factorId: string): Promise<ReceiptImage | null> {
    const uid = requireUid();
    const cached = await idbStore.getCloudReceipt(uid, factorId);
    if (cached) return cached;
    const res = await fetch(`/api/receipts?factorId=${encodeURIComponent(factorId)}`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'X-App-Lang': getLang() },
    });
    if (res.status === 401) throw new CloudUnauthorizedError();
    if (!res.ok) return null;
    const data = (await res.json()) as { receipt?: ReceiptImage };
    if (data.receipt) {
      await idbStore.putCloudReceipt(uid, data.receipt);
      return data.receipt;
    }
    return null;
  },

  async getAllReceipts(): Promise<ReceiptImage[]> {
    const uid = requireUid();
    try {
      const res = await fetch('/api/sync?receipts=all', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'X-App-Lang': getLang() },
      });
      if (res.status === 401) throw new CloudUnauthorizedError();
      if (res.ok) {
        const data = (await res.json()) as { receipts?: ReceiptImage[] };
        if (Array.isArray(data.receipts)) {
          await idbStore.replaceCloudReceipts(uid, data.receipts);
          return data.receipts;
        }
      }
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) throw err;
    }
    return idbStore.getAllCloudReceipts(uid);
  },

  async bulkPutSnapshot(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const uid = requireUid();
    const prev = await getSnapshotOrEmpty(uid);
    const cMap = new Map(prev.companies.map((c) => [c.id, c]));
    for (const c of snapshot.companies) cMap.set(c.id, c);
    const fMap = new Map(prev.factors.map((f) => [f.id, f]));
    for (const f of snapshot.factors) fMap.set(f.id, f);
    const pMap = new Map(prev.payments.map((p) => [p.id, p]));
    for (const p of snapshot.payments) pMap.set(p.id, p);
    await idbStore.putCloudSnapshot(uid, {
      companies: Array.from(cMap.values()),
      factors: Array.from(fMap.values()),
      payments: Array.from(pMap.values()),
    });
    if (receipts) {
      for (const r of receipts) {
        await idbStore.putCloudReceipt(uid, r);
      }
    }
    await queueAndTryFlush(uid, {
      type: 'bulk_put',
      companies: snapshot.companies,
      factors: snapshot.factors,
      payments: snapshot.payments,
      ...(receipts ? { receipts } : {}),
    });
  },

  async replaceAll(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const uid = requireUid();
    await idbStore.putCloudSnapshot(uid, snapshot);
    if (receipts) {
      await idbStore.replaceCloudReceipts(uid, receipts);
    }
    await queueAndTryFlush(uid, {
      type: 'replace_all',
      companies: snapshot.companies,
      factors: snapshot.factors,
      payments: snapshot.payments,
      ...(receipts ? { receipts } : {}),
    });
  },

  async deleteSampleData(
    companyIds: string[],
    factorIds: string[],
    paymentIds: string[]
  ): Promise<void> {
    const uid = requireUid();
    const snap = await getSnapshotOrEmpty(uid);
    const cSet = new Set(companyIds);
    const fSet = new Set(factorIds);
    const pSet = new Set(paymentIds);
    await idbStore.putCloudSnapshot(uid, {
      companies: snap.companies.filter((c) => !cSet.has(c.id)),
      factors: snap.factors.filter((f) => !fSet.has(f.id)),
      payments: snap.payments.filter((p) => !pSet.has(p.id)),
    });
    for (const fid of factorIds) {
      await idbStore.deleteCloudReceipt(uid, fid);
    }
    await queueAndTryFlush(uid, {
      type: 'delete_sample',
      companyIds,
      factorIds,
      paymentIds,
    });
  },
};
