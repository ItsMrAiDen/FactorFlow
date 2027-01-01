import {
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
import { cloudStore, setCloudUserScope } from './cloudStore';
import {
  TOMAN_TO_RIAL,
  csvEscape,
  downloadTextFile,
  formatDateJalali,
  todayISO,
} from './format';
import {
  getBalanceStateLabel,
  getCompanyRoleLabel,
  getDepartmentMeta,
  getLang,
  getStatusLabel,
  tr,
} from './i18n';
import { computeFactors, getFactorBalanceState } from './compute';
import { normalizeFactorSerials, normalizePaymentSerials } from './serials';

let currentMode: StorageMode = 'local';

export function setStorageMode(mode: StorageMode, uid?: string | null): void {
  currentMode = mode;
  setCloudUserScope(mode === 'cloud' ? uid ?? null : null);
}

export function getStorageMode(): StorageMode {
  return currentMode;
}

function activeStore() {
  return currentMode === 'cloud' ? cloudStore : idbStore;
}

export const storage = {
  mode(): StorageMode {
    return currentMode;
  },

  async loadAll(): Promise<StoreSnapshot> {
    const snap = await activeStore().loadAll();
    const { factors, updated: updatedFactors } = normalizeFactorSerials(snap.factors);
    const { payments, updated: updatedPayments } = normalizePaymentSerials(snap.payments);
    if (updatedFactors.length > 0 || updatedPayments.length > 0) {
      try {
        await activeStore().bulkPutSnapshot({
          companies: [],
          factors: updatedFactors,
          payments: updatedPayments,
        });
      } catch (err) {
        console.warn('ذخیره شماره‌های ترتیبی فاکتورها و تسویه‌ها ناموفق بود:', err);
      }
    }
    return { ...snap, factors, payments };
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
    throw new Error(tr('فایل JSON نامعتبر است.', 'Invalid JSON file.'));
  }
  if (!Array.isArray(parsed.companies) || !Array.isArray(parsed.factors) || !Array.isArray(parsed.payments)) {
    throw new Error(
      tr(
        'فایل پشتیبان آرایه‌های شرکت‌ها، فاکتورها یا پرداخت‌ها را ندارد.',
        'Backup file is missing companies, factors, or payments data.'
      )
    );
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
  const lang = getLang();
  const isEn = lang === 'en';
  const companyMap = new Map<string, Company>();
  for (const c of snapshot.companies) {
    companyMap.set(c.id, c);
  }
  const computedFactors = computeFactors(snapshot.factors, snapshot.payments)
    .filter((f) => (scope === 'all' ? true : f.department === scope))
    .sort((a, b) => b.date.localeCompare(a.date));

  const headers = isEn
    ? [
        'Department',
        'Company',
        'Role',
        'Phone',
        'Factor Date (Jalali)',
        'Factor Date (ISO)',
        'Serial #',
        'Factor #',
        'Items / Products',
        'Direction',
        'Total (Toman)',
        'Total (Rial)',
        'Paid So Far (Toman)',
        'Paid So Far (Rial)',
        'Remaining (Toman)',
        'Remaining (Rial)',
        'Overpaid (Toman)',
        'Overpaid (Rial)',
        'Status',
        'Payments Count',
        'Has Receipt Photo',
        'Notes',
      ]
    : [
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
      getDepartmentMeta(f.department, lang).name,
      company?.name ?? (isEn ? 'Unknown' : 'نامشخص'),
      company ? getCompanyRoleLabel(company.role, lang) : '',
      company?.phone ?? '',
      formatDateJalali(f.date),
      f.date,
      f.serialNumber,
      f.factorNumber,
      f.items,
      getBalanceStateLabel(getFactorBalanceState(f), lang),
      totalToman,
      totalToman * TOMAN_TO_RIAL,
      paidToman,
      paidToman * TOMAN_TO_RIAL,
      remainingToman,
      remainingToman * TOMAN_TO_RIAL,
      overpaidToman,
      overpaidToman * TOMAN_TO_RIAL,
      getStatusLabel(f.status, lang),
      f.payments.length,
      f.hasReceipt ? (isEn ? 'Yes' : 'بله') : (isEn ? 'No' : 'خیر'),
      f.notes,
    ]
      .map(csvEscape)
      .join(',');
  });

  // UTF-8 BOM helps Excel display Unicode text cleanly.
  const csv = `\uFEFF${[headers.map(csvEscape).join(','), ...rows].join('\r\n')}`;
  const label = scope === 'all' ? 'full-store' : scope;
  downloadTextFile(`factorflow-${label}-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
}
