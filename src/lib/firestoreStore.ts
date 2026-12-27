import type {
  Company,
  Factor,
  Payment,
  ReceiptImage,
  StoreSnapshot,
} from '../types';
import { getFirestoreCtx, hasFirebaseEnv } from './firebaseClient';
import { getCurrentCloudUid } from './firebaseAuth';

export function isFirebaseConfigured(): boolean {
  return hasFirebaseEnv();
}

const USERS_COLLECTION = 'users';

async function requireUid(): Promise<string> {
  const uid = await getCurrentCloudUid();
  if (!uid) {
    throw new Error('ابتدا باید وارد حساب کاربری خود شوید.');
  }
  return uid;
}

function userSubCol(
  fs: typeof import('firebase/firestore'),
  db: import('firebase/firestore').Firestore,
  uid: string,
  name: 'companies' | 'factors' | 'payments' | 'receipts'
) {
  return fs.collection(db, USERS_COLLECTION, uid, name);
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
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const [cSnap, fSnap, pSnap] = await Promise.all([
      fs.getDocs(userSubCol(fs, db, uid, 'companies')),
      fs.getDocs(userSubCol(fs, db, uid, 'factors')),
      fs.getDocs(userSubCol(fs, db, uid, 'payments')),
    ]);
    return {
      companies: cSnap.docs.map((d) => d.data() as Company),
      factors: fSnap.docs.map((d) => d.data() as Factor),
      payments: pSnap.docs.map((d) => d.data() as Payment),
    };
  },

  async saveCompany(company: Company): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    await fs.setDoc(
      fs.doc(userSubCol(fs, db, uid, 'companies'), company.id),
      stripUndefined(company as unknown as Record<string, unknown>)
    );
  },

  async deleteCompanyCascade(companyId: string, factorIds: string[], paymentIds: string[]): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'companies'), companyId)),
    ];
    for (const fid of factorIds) {
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'factors'), fid)));
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'receipts'), fid)));
    }
    for (const pid of paymentIds) {
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'payments'), pid)));
    }
    await commitBatches(fs, db, ops);
  },

  async saveFactor(factor: Factor, receipt?: ReceiptImage | null, removeReceipt?: boolean): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'factors'), factor.id),
          stripUndefined(factor as unknown as Record<string, unknown>)
        ),
    ];
    if (receipt) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'receipts'), receipt.id),
          stripUndefined(receipt as unknown as Record<string, unknown>)
        )
      );
    } else if (removeReceipt) {
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'receipts'), factor.id)));
    }
    await commitBatches(fs, db, ops);
  },

  async deleteFactorCascade(factorId: string, paymentIds: string[]): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [
      (b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'factors'), factorId)),
      (b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'receipts'), factorId)),
    ];
    for (const pid of paymentIds) {
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'payments'), pid)));
    }
    await commitBatches(fs, db, ops);
  },

  async savePayment(payment: Payment): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    await fs.setDoc(
      fs.doc(userSubCol(fs, db, uid, 'payments'), payment.id),
      stripUndefined(payment as unknown as Record<string, unknown>)
    );
  },

  async deletePayment(paymentId: string): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    await fs.deleteDoc(fs.doc(userSubCol(fs, db, uid, 'payments'), paymentId));
  },

  async getReceipt(factorId: string): Promise<ReceiptImage | null> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const snap = await fs.getDoc(fs.doc(userSubCol(fs, db, uid, 'receipts'), factorId));
    return snap.exists() ? (snap.data() as ReceiptImage) : null;
  },

  async getAllReceipts(): Promise<ReceiptImage[]> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const snap = await fs.getDocs(userSubCol(fs, db, uid, 'receipts'));
    return snap.docs.map((d) => d.data() as ReceiptImage);
  },

  async bulkPutSnapshot(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const c of snapshot.companies) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'companies'), c.id),
          stripUndefined(c as unknown as Record<string, unknown>)
        )
      );
    }
    for (const f of snapshot.factors) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'factors'), f.id),
          stripUndefined(f as unknown as Record<string, unknown>)
        )
      );
    }
    for (const p of snapshot.payments) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'payments'), p.id),
          stripUndefined(p as unknown as Record<string, unknown>)
        )
      );
    }
    if (receipts) {
      for (const r of receipts) {
        ops.push((b) =>
          b.set(
            fs.doc(userSubCol(fs, db, uid, 'receipts'), r.id),
            stripUndefined(r as unknown as Record<string, unknown>)
          )
        );
      }
    }
    await commitBatches(fs, db, ops);
  },

  async replaceAll(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const [cSnap, fSnap, pSnap, rSnap] = await Promise.all([
      fs.getDocs(userSubCol(fs, db, uid, 'companies')),
      fs.getDocs(userSubCol(fs, db, uid, 'factors')),
      fs.getDocs(userSubCol(fs, db, uid, 'payments')),
      receipts ? fs.getDocs(userSubCol(fs, db, uid, 'receipts')) : Promise.resolve(null),
    ]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const d of cSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of fSnap.docs) ops.push((b) => b.delete(d.ref));
    for (const d of pSnap.docs) ops.push((b) => b.delete(d.ref));
    if (rSnap) {
      for (const d of rSnap.docs) ops.push((b) => b.delete(d.ref));
    }
    for (const c of snapshot.companies) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'companies'), c.id),
          stripUndefined(c as unknown as Record<string, unknown>)
        )
      );
    }
    for (const f of snapshot.factors) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'factors'), f.id),
          stripUndefined(f as unknown as Record<string, unknown>)
        )
      );
    }
    for (const p of snapshot.payments) {
      ops.push((b) =>
        b.set(
          fs.doc(userSubCol(fs, db, uid, 'payments'), p.id),
          stripUndefined(p as unknown as Record<string, unknown>)
        )
      );
    }
    if (receipts) {
      for (const r of receipts) {
        ops.push((b) =>
          b.set(
            fs.doc(userSubCol(fs, db, uid, 'receipts'), r.id),
            stripUndefined(r as unknown as Record<string, unknown>)
          )
        );
      }
    }
    await commitBatches(fs, db, ops);
  },

  async deleteSampleData(companyIds: string[], factorIds: string[], paymentIds: string[]): Promise<void> {
    const [{ db, fs }, uid] = await Promise.all([getFirestoreCtx(), requireUid()]);
    const ops: Array<(batch: import('firebase/firestore').WriteBatch) => void> = [];
    for (const id of companyIds) ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'companies'), id)));
    for (const id of factorIds) {
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'factors'), id)));
      ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'receipts'), id)));
    }
    for (const id of paymentIds) ops.push((b) => b.delete(fs.doc(userSubCol(fs, db, uid, 'payments'), id)));
    await commitBatches(fs, db, ops);
  },

  async subscribeAll(
    uid: string,
    onUpdate: (snapshot: StoreSnapshot) => void,
    onError: (err: Error) => void
  ): Promise<() => void> {
    const { db, fs } = await getFirestoreCtx();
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
      userSubCol(fs, db, uid, 'companies'),
      (snap) => {
        companies = snap.docs.map((d) => d.data() as Company);
        readyC = true;
        emit();
      },
      (err) => onError(err)
    );
    const u2 = fs.onSnapshot(
      userSubCol(fs, db, uid, 'factors'),
      (snap) => {
        factors = snap.docs.map((d) => d.data() as Factor);
        readyF = true;
        emit();
      },
      (err) => onError(err)
    );
    const u3 = fs.onSnapshot(
      userSubCol(fs, db, uid, 'payments'),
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
