import {
  BALANCE_STATE_LABELS,
  COMPANY_ROLE_LABELS,
  DEPARTMENTS,
  STATUS_LABELS,
  type Company,
  type DepartmentId,
  type ExportBundle,
  type Factor,
  type Payment,
  type ReceiptImage,
  type StorageMode,
  type StoreSnapshot,
} from '../types';
import { idbStore } from './idbStore';
import { firestoreStore } from './firestoreStore';
import { hasFirebaseEnv } from './firebaseClient';
import {
  TOMAN_TO_RIAL,
  csvEscape,
  downloadTextFile,
  formatDateJalali,
  todayISO,
} from './format';
import { computeFactors, getFactorBalanceState } from './compute';
import { normalizeFactorSerials } from './serials';

let currentMode: StorageMode = 'local';

export function setStorageMode(mode: StorageMode): void {
  currentMode = mode;
}

export function getStorageMode(): StorageMode {
  return currentMode;
}

export function canUseCloudSync(): boolean {
  return hasFirebaseEnv();
}

function activeStore() {
  return currentMode === 'firebase' ? firestoreStore : idbStore;
}

export const storage = {
  mode(): StorageMode {
    return currentMode;
  },

  async loadAll(): Promise<StoreSnapshot> {
    const snap = await activeStore().loadAll();
    // One-time upgrade for stores created before sequential factor numbers existed:
    // give legacy factors stable numbers and save them back.
    const { factors, updated } = normalizeFactorSerials(snap.factors);
    if (updated.length > 0) {
      try {
        await activeStore().bulkPutSnapshot({ companies: [], factors: updated, payments: [] });
      } catch (err) {
        console.warn('ذخیره شماره‌های ترتیبی فاکتورها ناموفق بود:', err);
      }
    }
    return { ...snap, factors };
  },

  subscribeIfCloud(
    uid: string | null,
    onUpdate: (snapshot: StoreSnapshot) => void,
    onError: (err: Error) => void
  ): Promise<(() => void) | null> {
    if (currentMode !== 'firebase' || !uid) return Promise.resolve(null);
    return firestoreStore.subscribeAll(uid, onUpdate, onError);
  },

  saveCompany(company: Company): Promise<void> {
    return activeStore().saveCompany(company);
  },

  deleteCompanyCascade(companyId: string, factorIds: string[], paymentIds: string[]): Promise<void> {
    return activeStore().deleteCompanyCascade(companyId, factorIds, paymentIds);
  },

  saveFactor(factor: Factor, receipt?: ReceiptImage | null, removeReceipt?: boolean): Promise<void> {
    return activeStore().saveFactor(factor, receipt, removeReceipt);
  },

  deleteFactorCascade(factorId: string, paymentIds: string[]): Promise<void> {
    return activeStore().deleteFactorCascade(factorId, paymentIds);
  },

  savePayment(payment: Payment): Promise<void> {
    return activeStore().savePayment(payment);
  },

  deletePayment(paymentId: string): Promise<void> {
    return activeStore().deletePayment(paymentId);
  },

  getReceipt(factorId: string): Promise<ReceiptImage | null> {
    return activeStore().getReceipt(factorId);
  },

  getAllReceipts(): Promise<ReceiptImage[]> {
    return activeStore().getAllReceipts();
  },

  bulkPutSnapshot(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    return activeStore().bulkPutSnapshot(snapshot, receipts);
  },

  replaceAll(snapshot: StoreSnapshot, receipts?: ReceiptImage[]): Promise<void> {
    return activeStore().replaceAll(snapshot, receipts);
  },

  deleteSampleData(companyIds: string[], factorIds: string[], paymentIds: string[]): Promise<void> {
    return activeStore().deleteSampleData(companyIds, factorIds, paymentIds);
  },
};

export async function exportJsonBackup(snapshot: StoreSnapshot, includeReceipts: boolean): Promise<void> {
  const receipts = includeReceipts ? await storage.getAllReceipts() : undefined;
  const bundle: ExportBundle = {
    app: 'FactorFlow',
    version: 1,
    exportedAt: new Date().toISOString(),
    companies: snapshot.companies,
    factors: snapshot.factors,
    payments: snapshot.payments,
    ...(receipts ? { receipts } : {}),
  };
  downloadTextFile(
    `factorflow-backup-${todayISO()}.json`,
    JSON.stringify(bundle, null, 2),
    'application/json'
  );
}

export function parseImportBundle(rawJson: string): ExportBundle {
  const parsed = JSON.parse(rawJson) as Partial<ExportBundle>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('فایل JSON نامعتبر است.');
  }
  if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.factors) || !Array.isArray(parsed.payments)) {
    throw new Error('فایل پشتیبان آرایه‌های شرکت‌ها، فاکتورها یا پرداخت‌ها را ندارد.');
  }
  return {
    app: 'FactorFlow',
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    companies: parsed.companies,
    factors: normalizeFactorSerials(parsed.factors).factors,
    payments: parsed.payments,
    receipts: Array.isArray(parsed.receipts) ? parsed.receipts : undefined,
  };
}

export function exportCsv(snapshot: StoreSnapshot, scope: DepartmentId | 'all'): void {
  const companyMap = new Map<string, Company>();
  for (const c of snapshot.companies) {
    companyMap.set(c.id, c);
  }
  const computedFactors = computeFactors(snapshot.factors, snapshot.payments)
    .filter((f) => (scope === 'all' ? true : f.department === scope))
    .sort((a, b) => b.date.localeCompare(a.date));

  const headers = [
    'بخش',
    'شرکت',
    'نقش',
    'تلفن',
    'تاریخ فاکتور (شمسی)',
    'تاریخ فاکتور (میلادی)',
    'شماره ترتیبی',
    'شماره فاکتور',
    'اقلام / محصولات',
    'جهت',
    'مبلغ کل (تومان)',
    'مبلغ کل (ریال)',
    'پرداخت‌شده تاکنون (تومان)',
    'پرداخت‌شده تاکنون (ریال)',
    'باقیمانده (تومان)',
    'باقیمانده (ریال)',
    'اضافه‌پرداخت (تومان)',
    'اضافه‌پرداخت (ریال)',
    'وضعیت',
    'تعداد پرداخت‌ها',
    'دارای عکس رسید',
    'یادداشت',
  ];

  const rows = computedFactors.map((f) => {
    const company = companyMap.get(f.companyId);
    const totalToman = Math.round(f.totalAmount);
    const paidToman = Math.round(f.paidAmount);
    const remainingToman = Math.round(f.remainingAmount);
    const overpaidToman = Math.round(f.overpaidAmount);
    return [
      DEPARTMENTS[f.department].name,
      company?.name ?? 'نامشخص',
      company ? COMPANY_ROLE_LABELS[company.role] : '',
      company?.phone ?? '',
      formatDateJalali(f.date),
      f.date,
      f.serialNumber,
      f.factorNumber,
      f.items,
      BALANCE_STATE_LABELS[getFactorBalanceState(f)],
      totalToman,
      totalToman * TOMAN_TO_RIAL,
      paidToman,
      paidToman * TOMAN_TO_RIAL,
      remainingToman,
      remainingToman * TOMAN_TO_RIAL,
      overpaidToman,
      overpaidToman * TOMAN_TO_RIAL,
      STATUS_LABELS[f.status],
      f.payments.length,
      f.hasReceipt ? 'بله' : 'خیر',
      f.notes,
    ]
      .map(csvEscape)
      .join(',');
  });

  // UTF-8 BOM helps Excel display Persian text correctly.
  const csv = `\uFEFF${[headers.map(csvEscape).join(','), ...rows].join('\r\n')}`;
  const label = scope === 'all' ? 'full-store' : scope;
  downloadTextFile(`factorflow-${label}-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
}
