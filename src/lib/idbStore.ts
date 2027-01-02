import type {
  BackupSummary,
  Company,
  DepartmentId,
  ExportBundle,
  Factor,
  Payment,
  ReceiptImage,
  StoreSnapshot,
} from '../types';

const DB_NAME = 'factorflow_db_v1';
const DB_VERSION = 4;

const STORES = {
  companies: 'companies',
  factors: 'factors',
  payments: 'payments',
  receipts: 'receipts',
  backups: 'backups',
  backupData: 'backupData',
  cloudSnapshots: 'cloudSnapshots',
  syncOutbox: 'syncOutbox',
  cloudReceipts: 'cloudReceipts',
  meta: 'meta',
} as const;

export interface CloudSnapshotCache extends StoreSnapshot {
  uid: string;
  updatedAt: string;
}

export interface OutboxEntry {
  id: string;
  uid: string;
  createdAt: string;
  op: Record<string, unknown>;
}

export interface CloudReceiptEntry {
  key: string; // `${uid}:${factorId}`
  uid: string;
  factorId: string;
  receipt: ReceiptImage;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.companies)) {
        const s = db.createObjectStore(STORES.companies, { keyPath: 'id' });
        s.createIndex('department', 'department', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.factors)) {
        const s = db.createObjectStore(STORES.factors, { keyPath: 'id' });
        s.createIndex('department', 'department', { unique: false });
        s.createIndex('companyId', 'companyId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.payments)) {
        const s = db.createObjectStore(STORES.payments, { keyPath: 'id' });
        s.createIndex('department', 'department', { unique: false });
        s.createIndex('factorId', 'factorId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.receipts)) {
        const s = db.createObjectStore(STORES.receipts, { keyPath: 'id' });
        s.createIndex('department', 'department', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.backups)) {
        const s = db.createObjectStore(STORES.backups, { keyPath: 'id' });
        s.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.backupData)) {
        db.createObjectStore(STORES.backupData, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.cloudSnapshots)) {
        db.createObjectStore(STORES.cloudSnapshots, { keyPath: 'uid' });
      }
      if (!db.objectStoreNames.contains(STORES.syncOutbox)) {
        const s = db.createObjectStore(STORES.syncOutbox, { keyPath: 'id' });
        s.createIndex('uid', 'uid', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.cloudReceipts)) {
        const s = db.createObjectStore(STORES.cloudReceipts, { keyPath: 'key' });
        s.createIndex('uid', 'uid', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('باز کردن IndexedDB ناموفق بود'));
    };
  });
  return dbPromise;
}

function runTx<T>(
  storeNames: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | void
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        let result: T;
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error ?? new Error('تراکنش IndexedDB ناموفق بود'));
        tx.onabort = () => reject(tx.error ?? new Error('تراکنش IndexedDB لغو شد'));
        Promise.resolve(fn(tx))
          .then((val) => {
            if (val !== undefined) result = val;
          })
          .catch((err) => {
            try {
              tx.abort();
            } catch {
              // ignore
            }
            reject(err);
          });
      })
  );
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('درخواست IndexedDB ناموفق بود'));
  });
}

export const idbStore = {
  async loadAll(): Promise<StoreSnapshot> {
    const db = await openDB();
    const tx = db.transaction([STORES.companies, STORES.factors, STORES.payments], 'readonly');
    const [companies, factors, payments] = await Promise.all([
      reqToPromise<Company[]>(tx.objectStore(STORES.companies).getAll()),
      reqToPromise<Factor[]>(tx.objectStore(STORES.factors).getAll()),
      reqToPromise<Payment[]>(tx.objectStore(STORES.payments).getAll()),
    ]);
    return { companies, factors, payments };
  },

  async saveCompany(company: Company): Promise<void> {
    await runTx([STORES.companies], 'readwrite', (tx) => {
      tx.objectStore(STORES.companies).put(company);
    });
  },

  async deleteCompanyCascade(companyId: string, factorIds: string[], paymentIds: string[]): Promise<void> {
    await runTx(
      [STORES.companies, STORES.factors, STORES.payments, STORES.receipts],
      'readwrite',
      (tx) => {
        tx.objectStore(STORES.companies).delete(companyId);
        const fStore = tx.objectStore(STORES.factors);
        const rStore = tx.objectStore(STORES.receipts);
        for (const fid of factorIds) {
          fStore.delete(fid);
          rStore.delete(fid);
        }
        const pStore = tx.objectStore(STORES.payments);
        for (const pid of paymentIds) {
          pStore.delete(pid);
        }
      }
    );
  },

  async saveFactor(factor: Factor, receipt?: ReceiptImage | null, removeReceipt?: boolean): Promise<void> {
    await runTx([STORES.factors, STORES.receipts], 'readwrite', (tx) => {
      tx.objectStore(STORES.factors).put(factor);
      if (receipt) {
        tx.objectStore(STORES.receipts).put(receipt);
      } else if (removeReceipt) {
        tx.objectStore(STORES.receipts).delete(factor.id);
      }
    });
  },

  async deleteFactorCascade(factorId: string, paymentIds: string[]): Promise<void> {
    await runTx([STORES.factors, STORES.payments, STORES.receipts], 'readwrite', (tx) => {
      tx.objectStore(STORES.factors).delete(factorId);
      tx.objectStore(STORES.receipts).delete(factorId);
      const pStore = tx.objectStore(STORES.payments);
      for (const pid of paymentIds) {
        pStore.delete(pid);
      }
    });
  },

  async savePayment(payment: Payment): Promise<void> {
    await runTx([STORES.payments], 'readwrite', (tx) => {
      tx.objectStore(STORES.payments).put(payment);
    });
  },

  async deletePayment(paymentId: string): Promise<void> {
    await runTx([STORES.payments], 'readwrite', (tx) => {
      tx.objectStore(STORES.payments).delete(paymentId);
    });
  },

  async getReceipt(factorId: string): Promise<ReceiptImage | null> {
    const db = await openDB();
    const tx = db.transaction([STORES.receipts], 'readonly');
    const item = await reqToPromise<ReceiptImage | undefined>(
      tx.objectStore(STORES.receipts).get(factorId)
    );
    return item ?? null;
  },

  async getAllReceipts(): Promise<ReceiptImage[]> {
    const db = await openDB();
    const tx = db.transaction([STORES.receipts], 'readonly');
    return reqToPromise<ReceiptImage[]>(tx.objectStore(STORES.receipts).getAll());
  },

  async bulkPutSnapshot(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    await runTx(
      [STORES.companies, STORES.factors, STORES.payments, STORES.receipts],
      'readwrite',
      (tx) => {
        const cStore = tx.objectStore(STORES.companies);
        const fStore = tx.objectStore(STORES.factors);
        const pStore = tx.objectStore(STORES.payments);
        const rStore = tx.objectStore(STORES.receipts);
        for (const c of snapshot.companies) cStore.put(c);
        for (const f of snapshot.factors) fStore.put(f);
        for (const p of snapshot.payments) pStore.put(p);
        if (receipts) {
          for (const r of receipts) rStore.put(r);
        }
      }
    );
  },

  async replaceAll(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    await runTx(
      [STORES.companies, STORES.factors, STORES.payments, STORES.receipts],
      'readwrite',
      (tx) => {
        tx.objectStore(STORES.companies).clear();
        tx.objectStore(STORES.factors).clear();
        tx.objectStore(STORES.payments).clear();
        if (receipts) {
          tx.objectStore(STORES.receipts).clear();
        }
        const cStore = tx.objectStore(STORES.companies);
        const fStore = tx.objectStore(STORES.factors);
        const pStore = tx.objectStore(STORES.payments);
        const rStore = tx.objectStore(STORES.receipts);
        for (const c of snapshot.companies) cStore.put(c);
        for (const f of snapshot.factors) fStore.put(f);
        for (const p of snapshot.payments) pStore.put(p);
        if (receipts) {
          for (const r of receipts) rStore.put(r);
        }
      }
    );
  },

  async deleteSampleData(companyIds: string[], factorIds: string[], paymentIds: string[]): Promise<void> {
    await runTx(
      [STORES.companies, STORES.factors, STORES.payments, STORES.receipts],
      'readwrite',
      (tx) => {
        const cStore = tx.objectStore(STORES.companies);
        const fStore = tx.objectStore(STORES.factors);
        const pStore = tx.objectStore(STORES.payments);
        const rStore = tx.objectStore(STORES.receipts);
        for (const id of companyIds) cStore.delete(id);
        for (const id of factorIds) {
          fStore.delete(id);
          rStore.delete(id);
        }
        for (const id of paymentIds) pStore.delete(id);
      }
    );
  },

  async getReceiptCountByDepartment(department: DepartmentId): Promise<number> {
    const db = await openDB();
    const tx = db.transaction([STORES.receipts], 'readonly');
    const index = tx.objectStore(STORES.receipts).index('department');
    return reqToPromise<number>(index.count(department));
  },

  // ---- Local backup snapshots (metadata + bundle stored separately to keep listing light) ----

  async putBackup(summary: BackupSummary, bundle: ExportBundle): Promise<void> {
    await runTx([STORES.backups, STORES.backupData], 'readwrite', (tx) => {
      tx.objectStore(STORES.backups).put(summary);
      tx.objectStore(STORES.backupData).put({ id: summary.id, bundle });
    });
  },

  async listBackupSummaries(): Promise<BackupSummary[]> {
    const db = await openDB();
    const tx = db.transaction([STORES.backups], 'readonly');
    return reqToPromise<BackupSummary[]>(tx.objectStore(STORES.backups).getAll());
  },

  async getBackupBundle(id: string): Promise<ExportBundle | null> {
    const db = await openDB();
    const tx = db.transaction([STORES.backupData], 'readonly');
    const item = await reqToPromise<{ id: string; bundle: ExportBundle } | undefined>(
      tx.objectStore(STORES.backupData).get(id)
    );
    return item?.bundle ?? null;
  },

  async deleteBackup(id: string): Promise<void> {
    await runTx([STORES.backups, STORES.backupData], 'readwrite', (tx) => {
      tx.objectStore(STORES.backups).delete(id);
      tx.objectStore(STORES.backupData).delete(id);
    });
  },

  // ---- Cloud offline cache & sync outbox (per-uid) ----

  async getCloudSnapshot(uid: string): Promise<CloudSnapshotCache | null> {
    const db = await openDB();
    const tx = db.transaction([STORES.cloudSnapshots], 'readonly');
    const item = await reqToPromise<CloudSnapshotCache | undefined>(
      tx.objectStore(STORES.cloudSnapshots).get(uid)
    );
    return item ?? null;
  },

  async putCloudSnapshot(uid: string, snapshot: StoreSnapshot): Promise<void> {
    const record: CloudSnapshotCache = {
      uid,
      companies: snapshot.companies,
      factors: snapshot.factors,
      payments: snapshot.payments,
      updatedAt: new Date().toISOString(),
    };
    await runTx([STORES.cloudSnapshots], 'readwrite', (tx) => {
      tx.objectStore(STORES.cloudSnapshots).put(record);
    });
  },

  async listOutbox(uid: string): Promise<OutboxEntry[]> {
    const db = await openDB();
    const tx = db.transaction([STORES.syncOutbox], 'readonly');
    const index = tx.objectStore(STORES.syncOutbox).index('uid');
    const list = await reqToPromise<OutboxEntry[]>(index.getAll(uid));
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  },

  async enqueueOutbox(entry: OutboxEntry): Promise<void> {
    await runTx([STORES.syncOutbox], 'readwrite', (tx) => {
      tx.objectStore(STORES.syncOutbox).put(entry);
    });
  },

  async removeOutboxEntries(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await runTx([STORES.syncOutbox], 'readwrite', (tx) => {
      const store = tx.objectStore(STORES.syncOutbox);
      for (const id of ids) store.delete(id);
    });
  },

  async getCloudReceipt(uid: string, factorId: string): Promise<ReceiptImage | null> {
    const db = await openDB();
    const tx = db.transaction([STORES.cloudReceipts], 'readonly');
    const item = await reqToPromise<CloudReceiptEntry | undefined>(
      tx.objectStore(STORES.cloudReceipts).get(`${uid}:${factorId}`)
    );
    return item?.receipt ?? null;
  },

  async putCloudReceipt(uid: string, receipt: ReceiptImage): Promise<void> {
    const entry: CloudReceiptEntry = {
      key: `${uid}:${receipt.id}`,
      uid,
      factorId: receipt.id,
      receipt,
    };
    await runTx([STORES.cloudReceipts], 'readwrite', (tx) => {
      tx.objectStore(STORES.cloudReceipts).put(entry);
    });
  },

  async deleteCloudReceipt(uid: string, factorId: string): Promise<void> {
    await runTx([STORES.cloudReceipts], 'readwrite', (tx) => {
      tx.objectStore(STORES.cloudReceipts).delete(`${uid}:${factorId}`);
    });
  },

  async getAllCloudReceipts(uid: string): Promise<ReceiptImage[]> {
    const db = await openDB();
    const tx = db.transaction([STORES.cloudReceipts], 'readonly');
    const index = tx.objectStore(STORES.cloudReceipts).index('uid');
    const entries = await reqToPromise<CloudReceiptEntry[]>(index.getAll(uid));
    return entries.map((e) => e.receipt);
  },

  async replaceCloudReceipts(uid: string, receipts: ReceiptImage[]): Promise<void> {
    const existing = await this.getAllCloudReceipts(uid);
    await runTx([STORES.cloudReceipts], 'readwrite', (tx) => {
      const store = tx.objectStore(STORES.cloudReceipts);
      for (const r of existing) store.delete(`${uid}:${r.id}`);
      for (const r of receipts) {
        store.put({
          key: `${uid}:${r.id}`,
          uid,
          factorId: r.id,
          receipt: r,
        } satisfies CloudReceiptEntry);
      }
    });
  },

  async getMeta<T>(key: string): Promise<T | null> {
    const db = await openDB();
    const tx = db.transaction([STORES.meta], 'readonly');
    const row = await reqToPromise<{ key: string; value: T } | undefined>(
      tx.objectStore(STORES.meta).get(key)
    );
    return row ? row.value : null;
  },

  async putMeta<T>(key: string, value: T): Promise<void> {
    await runTx([STORES.meta], 'readwrite', (tx) => {
      tx.objectStore(STORES.meta).put({ key, value });
    });
  },
};
