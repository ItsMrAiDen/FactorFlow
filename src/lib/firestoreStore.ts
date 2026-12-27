import type {
  Company,
  Factor,
  Payment,
  ReceiptImage,
  StoreSnapshot,
} from '../types';

export function getFirebaseConfig() {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? `${projectId}.firebaseapp.com`).trim(),
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? `${projectId}.appspot.com`).trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    appId,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig() !== null;
}

const ROOT_COLLECTION = 'factorflow_data';
const STORE_DOC = 'main';

// Cached lazy-loaded Firestore module + instance so Local Mode never pays Firebase bundle/RAM cost.
let firestoreCtxPromise: Promise<{
  db: import('firebase/firestore').Firestore;
  fs: typeof import('firebase/firestore');
}> | null = null;

async function getCtx() {
  if (firestoreCtxPromise) return firestoreCtxPromise;
  firestoreCtxPromise = (async () => {
    const config = getFirebaseConfig();
    if (!config) throw new Error('Firebase پیکربندی نشده است.');
    const [{ initializeApp, getApps }, fs] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
    ]);
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    let db: import('firebase/firestore').Firestore;
    try {
      db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({
          tabManager: fs.persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = fs.getFirestore(app);
    }
    return { db, fs };
  })();
  return firestoreCtxPromise;
}

function subCol(
  fs: typeof import('firebase/firestore'),
  db: import('firebase/firestore').Firestore,
  name: 'companies' | 'factors' | 'payments' | 'receipts'
) {
  return fs.collection(db, ROOT_COLLECTION, STORE_DOC, name);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

async function commitBatches(
  fs: typeof import('firebase/firestore'),
  db: import('firebase/firestore').Firestore,
  ops: Array<(batch: import('firebase/firestore').WriteBatch) => void>
) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = fs.writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK)) {
      op(batch);
    }
    await batch.commit();
  }
}

export const firestoreStore = {
  async loadAll(): Promise<StoreSnapshot> {
    const { db, fs } = await getCtx();
    const [cSnap, fSnap, pSnap] = await Promise.all([
      fs.getDocs(subCol(fs, db, 'companies')),
      fs.getDocs(subCol(fs, db, 'factors')),
      fs.getDocs(subCol(fs, db, 'payments')),
    ]);
    return {
      companies: cSnap.docs.map((d) => d.data() as Company),
      factors: fSnap.docs.map((d) => d.data() as Factor),
      payments: pSnap.docs.map((d) => d.data() as Payment),
    };
  },

  async saveCompany(company: Company): Promise<void> {
    const { db, fs } = await getCtx();
    await fs.setDoc(fs.doc(subCol(fs, db, 'companies'), company.id), stripUndefined(company as unknown as Record<string, unknown>));
  },

  async deleteCompanyCascade(companyId: string, factorIds: string[], paymentIds: string[]): Promise<void> {
    const { db, fs } = await getCtx();
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) => b.delete(fs.doc(subCol(fs, db, 'companies'), companyId)),
    ];
    for (const fid of factorIds) {
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'factors'), fid)));
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'receipts'), fid)));
    }
    for (const pid of paymentIds) {
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'payments'), pid)));
    }
    await commitBatches(fs, db, ops);
  },

  async saveFactor(factor: Factor, receipt?: ReceiptImage | null, removeReceipt?: boolean): Promise<void> {
    const { db, fs } = await getCtx();
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) => b.set(fs.doc(subCol(fs, db, 'factors'), factor.id), stripUndefined(factor as unknown as Record<string, unknown>)),
    ];
    if (receipt) {
      ops.push((b) =>
        b.set(fs.doc(subCol(fs, db, 'receipts'), receipt.id), stripUndefined(receipt as unknown as Record<string, unknown>))
      );
    } else if (removeReceipt) {
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'receipts'), factor.id)));
    }
    await commitBatches(fs, db, ops);
  },

  async deleteFactorCascade(factorId: string, paymentIds: string[]): Promise<void> {
    const { db, fs } = await getCtx();
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) => b.delete(fs.doc(subCol(fs, db, 'factors'), factorId)),
      (b) => b.delete(fs.doc(subCol(fs, db, 'receipts'), factorId)),
    ];
    for (const pid of paymentIds) {
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'payments'), pid)));
    }
    await commitBatches(fs, db, ops);
  },

  async savePayment(payment: Payment): Promise<void> {
    const { db, fs } = await getCtx();
    await fs.setDoc(fs.doc(subCol(fs, db, 'payments'), payment.id), stripUndefined(payment as unknown as Record<string, unknown>));
  },

  async deletePayment(paymentId: string): Promise<void> {
    const { db, fs } = await getCtx();
    await fs.deleteDoc(fs.doc(subCol(fs, db, 'payments'), paymentId));
  },

  async getReceipt(factorId: string): Promise<ReceiptImage | null> {
    const { db, fs } = await getCtx();
    const snap = await fs.getDoc(fs.doc(subCol(fs, db, 'receipts'), factorId));
    return snap.exists() ? (snap.data() as ReceiptImage) : null;
  },

  async getAllReceipts(): Promise<ReceiptImage[]> {
    const { db, fs } = await getCtx();
    const snap = await fs.getDocs(subCol(fs, db, 'receipts'));
    return snap.docs.map((d) => d.data() as ReceiptImage);
  },

  async bulkPutSnapshot(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const { db, fs } = await getCtx();
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const c of snapshot.companies) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'companies'), c.id), stripUndefined(c as unknown as Record<string, unknown>)));
    }
    for (const f of snapshot.factors) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'factors'), f.id), stripUndefined(f as unknown as Record<string, unknown>)));
    }
    for (const p of snapshot.payments) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'payments'), p.id), stripUndefined(p as unknown as Record<string, unknown>)));
    }
    if (receipts) {
      for (const r of receipts) {
        ops.push((b) => b.set(fs.doc(subCol(fs, db, 'receipts'), r.id), stripUndefined(r as unknown as Record<string, unknown>)));
      }
    }
    await commitBatches(fs, db, ops);
  },

  async replaceAll(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const { db, fs } = await getCtx();
    const [cSnap, fSnap, pSnap, rSnap] = await Promise.all([
      fs.getDocs(subCol(fs, db, 'companies')),
      fs.getDocs(subCol(fs, db, 'factors')),
      fs.getDocs(subCol(fs, db, 'payments')),
      receipts ? fs.getDocs(subCol(fs, db, 'receipts')) : Promise.resolve(null),
    ]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const d of cSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of fSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of pSnap.docs) ops.push((b) => b.delete(d.ref));
    if (rSnap) {
      for (const d of rSnap.docs) ops.push((b) => b.delete(d.ref));
    }
    for (const c of snapshot.companies) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'companies'), c.id), stripUndefined(c as unknown as Record<string, unknown>)));
    }
    for (const f of snapshot.factors) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'factors'), f.id), stripUndefined(f as unknown as Record<string, unknown>)));
    }
    for (const p of snapshot.payments) {
      ops.push((b) => b.set(fs.doc(subCol(fs, db, 'payments'), p.id), stripUndefined(p as unknown as Record<string, unknown>)));
    }
    if (receipts) {
      for (const r of receipts) {
        ops.push((b) => b.set(fs.doc(subCol(fs, db, 'receipts'), r.id), stripUndefined(r as unknown as Record<string, unknown>)));
      }
    }
    await commitBatches(fs, db, ops);
  },

  async deleteSampleData(companyIds: string[], factorIds: string[], paymentIds: string[]): Promise<void> {
    const { db, fs } = await getCtx();
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const id of companyIds) ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'companies'), id)));
    for (const id of factorIds) {
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'factors'), id)));
      ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'receipts'), id)));
    }
    for (const id of paymentIds) ops.push((b) => b.delete(fs.doc(subCol(fs, db, 'payments'), id)));
    await commitBatches(fs, db, ops);
  },

  async subscribeAll(onUpdate: (snapshot: StoreSnapshot) => void, onError: (err: Error) => void): Promise<() => void> {
    const { db, fs } = await getCtx();
    let companies: Company[] = [];
    let factors: Factor[] = [];
    let payments: Payment[] = [];
    let readyC = false;
    let readyF = false;
    let readyP = false;
    const emit = () => {
      if (readyC && readyF && readyP) {
        onUpdate({ companies: [...companies], factors: [...factors], payments: [...payments] });
      }
    };
    const u1 = fs.onSnapshot(
      subCol(fs, db, 'companies'),
      (snap) => {
        companies = snap.docs.map((d) => d.data() as Company);
        readyC = true;
        emit();
      },
      (err) => onError(err)
    );
    const u2 = fs.onSnapshot(
      subCol(fs, db, 'factors'),
      (snap) => {
        factors = snap.docs.map((d) => d.data() as Factor);
        readyF = true;
        emit();
      },
      (err) => onError(err)
    );
    const u3 = fs.onSnapshot(
      subCol(fs, db, 'payments'),
      (snap) => {
        payments = snap.docs.map((d) => d.data() as Payment);
        readyP = true;
        emit();
      },
      (err) => onError(err)
    );
    return () => {
      u1();
      u2();
      u3();
    };
  },
};
