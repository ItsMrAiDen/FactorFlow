export type DepartmentId = 'medicine' | 'cosmetics';

export type FactorDirection = 'we_owe' | 'they_owe';

export type FactorStatus = 'unpaid' | 'partial' | 'settled';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Card' | 'Check' | 'Other';

export type CompanyRole = 'Distributor' | 'Wholesaler' | 'Sales Rep' | 'Vendor' | 'Other';

export interface DepartmentMeta {
  id: DepartmentId;
  name: string;
  shortName: string;
  description: string;
}

export interface Company {
  id: string;
  department: DepartmentId;
  name: string;
  role: CompanyRole;
  phone: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface Factor {
  id: string;
  department: DepartmentId;
  companyId: string;
  /** Sequential number assigned by the app: first factor = 1, next = 2, ... */
  serialNumber: number;
  /** Printed invoice number on the paper factor (free text, may be empty). */
  factorNumber: string;
  date: string; // YYYY-MM-DD
  items: string;
  direction: FactorDirection;
  totalAmount: number;
  notes: string;
  hasReceipt: boolean;
  receiptSizeBytes?: number;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface Payment {
  id: string;
  department: DepartmentId;
  companyId: string;
  factorId: string;
  /** Sequential number assigned by the app: first settlement = 1, next = 2, ... */
  serialNumber?: number;
  datePaid: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
  reference: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface ReceiptImage {
  id: string; // Matches factor.id
  department: DepartmentId;
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  updatedAt: string;
}

export interface StoreSnapshot {
  companies: Company[];
  factors: Factor[];
  payments: Payment[];
}

export interface ExportBundle extends StoreSnapshot {
  version: number;
  exportedAt: string;
  app: 'FactorFlow';
  receipts?: ReceiptImage[];
}

export interface FactorComputed extends Factor {
  paidAmount: number;
  remainingAmount: number;
  /** Amount paid beyond the factor total (always >= 0). */
  overpaidAmount: number;
  status: FactorStatus;
  payments: Payment[];
}

/**
 * Effective balance state of a factor after payments are applied.
 * - `settled`: paid exactly the total (or total is zero)
 * - `overpaid_we_are_owed`: we owed the supplier and paid extra, so they now owe us the excess
 * - `overpaid_we_owe`: they owed us and paid extra, so we now owe them the excess
 */
export type FactorBalanceState =
  | 'we_owe'
  | 'they_owe'
  | 'settled'
  | 'overpaid_we_are_owed'
  | 'overpaid_we_owe';

export const BALANCE_STATE_LABELS: Record<FactorBalanceState, string> = {
  we_owe: 'ما بدهکاریم',
  they_owe: 'آن‌ها بدهکارند',
  settled: 'تسویه کامل',
  overpaid_we_are_owed: 'طلبکاریم',
  overpaid_we_owe: 'ما بدهکاریم',
};

export interface CompanyComputed extends Company {
  factorCount: number;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  /** Sum of overpayments across all factors of this company. */
  totalOverpaid: number;
  settledCount: number;
  unsettledCount: number;
  status: FactorStatus | 'empty';
}

export interface DepartmentSummary {
  department: DepartmentId;
  companyCount: number;
  factorCount: number;
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
}

export interface ScannedFactorResult {
  factorNumber: string;
  date: string;
  totalAmount: number | null;
  itemSummary: string;
  companyName: string;
  notes: string;
  department?: DepartmentId;
  direction?: FactorDirection;
}

/** Result of analyzing a factor photo or text (by AI or by the simple local parser). */
export interface AiFactorExtraction {
  department: DepartmentId;
  companyName: string;
  factorNumber: string;
  /** Gregorian ISO date (YYYY-MM-DD); empty string when not found. */
  date: string;
  /** Total amount in Tomans (whole number); null when not found. */
  totalAmount: number | null;
  items: string;
  notes: string;
  direction: FactorDirection;
}

export type QuickImportMode = 'photo' | 'text';

/** Reviewed data from the quick-import dialog, ready to be saved. */
export interface QuickImportDraft {
  department: DepartmentId;
  companyName: string;
  factorNumber: string;
  date: string;
  totalAmount: number;
  items: string;
  notes: string;
  direction: FactorDirection;
}

export interface QuickImportResult {
  companyId: string;
  companyName: string;
  department: DepartmentId;
  serialNumber: number;
  createdCompany: boolean;
}

export type StorageMode = 'local' | 'cloud';

export type BackupReason = 'auto' | 'manual' | 'pre-restore' | 'pre-import';

export const BACKUP_REASON_LABELS: Record<BackupReason, string> = {
  auto: 'خودکار',
  manual: 'دستی',
  'pre-restore': 'پیش از بازیابی',
  'pre-import': 'پیش از ورود پشتیبان',
};

/** A versioned snapshot stored inside IndexedDB for one-click restore. */
export interface BackupRecord {
  id: string;
  /** Optional owner key ('local' or Firebase uid) so accounts on a shared browser don't see each other's local backups. */
  ownerId?: string;
  createdAt: string;
  reason: BackupReason;
  companyCount: number;
  factorCount: number;
  paymentCount: number;
  receiptCount: number;
  sizeBytes: number;
  signature: string;
  bundle: ExportBundle;
}

export type BackupSummary = Omit<BackupRecord, 'bundle'>;

/** Scope for the analytics dashboard: one department or everything. */
export type StatsScope = 'all' | DepartmentId;

export type AnalyticsPeriod =
  | 'daily'
  | 'weekly'
  | '1m'
  | '3m'
  | '6m'
  | '9m'
  | '12m'
  | 'all'
  | 'custom';

export interface CustomDateRange {
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
}

export type CurrencyUnit = 'toman' | 'rial';

export interface SuggestionItem {
  id: string;
  text: string;
  status: 'open' | 'done';
  createdAt: string;
  updatedAt: string;
}

export type DeletedEntryKind = 'company' | 'factor' | 'payment';

export interface DeletedEntry {
  id: string;
  kind: DeletedEntryKind;
  label: string;
  detail: string;
  deletedAt: string;
  department?: DepartmentId;
  companies: Company[];
  factors: Factor[];
  payments: Payment[];
  receipts: ReceiptImage[];
}

export type FactorSortMode =
  | 'factor_num_desc'
  | 'factor_num_asc'
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'remaining_desc'
  | 'remaining_asc'
  | 'paid_desc'
  | 'paid_asc'
  | 'serial_desc'
  | 'serial_asc'
  | 'company_asc'
  | 'company_desc'
  | 'status_asc'
  | 'direction_asc';

export type AppView =
  | { kind: 'departments' }
  | { kind: 'factors' }
  | { kind: 'stats'; scope: StatsScope }
  | { kind: 'settlements'; department?: DepartmentId | 'all' }
  | { kind: 'directory'; department: DepartmentId }
  | {
      kind: 'company';
      department: DepartmentId;
      companyId: string;
      focusFactorId?: string;
      focusSection?: 'details' | 'settlements';
      focusPaymentId?: string;
    };

export const DEPARTMENTS: Record<DepartmentId, DepartmentMeta> = {
  medicine: {
    id: 'medicine',
    name: 'دارو و محصولات دارویی',
    shortName: 'دارو',
    description: 'داروهای نسخه‌ای، داروهای بدون نسخه، تجهیزات پزشکی و شرکت‌های پخش دارو.',
  },
  cosmetics: {
    id: 'cosmetics',
    name: 'آرایشی، بهداشتی و مراقبت شخصی',
    shortName: 'آرایشی و بهداشتی',
    description: 'محصولات مراقبت از پوست، آرایشی، بهداشتی، عطر و تأمین‌کنندگان مراقبت شخصی.',
  },
};

export const COMPANY_ROLES: CompanyRole[] = [
  'Distributor',
  'Wholesaler',
  'Sales Rep',
  'Vendor',
  'Other',
];

export const COMPANY_ROLE_LABELS: Record<CompanyRole, string> = {
  Distributor: 'پخش‌کننده',
  Wholesaler: 'عمده‌فروش',
  'Sales Rep': 'نماینده فروش',
  Vendor: 'فروشنده',
  Other: 'سایر',
};

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Bank Transfer',
  'Card',
  'Check',
  'Other',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: 'نقدی',
  'Bank Transfer': 'انتقال بانکی',
  Card: 'کارت',
  Check: 'چک',
  Other: 'سایر',
};

export const DIRECTION_LABELS: Record<FactorDirection, string> = {
  we_owe: 'ما بدهکاریم',
  they_owe: 'آن‌ها بدهکارند',
};

export const DIRECTION_OPTION_LABELS: Record<FactorDirection, string> = {
  we_owe: 'ما بدهکاریم (پرداختنی)',
  they_owe: 'آن‌ها بدهکارند (دریافتنی)',
};

export const STATUS_LABELS: Record<FactorStatus | 'empty', string> = {
  unpaid: 'پرداخت‌نشده',
  partial: 'پرداخت جزئی',
  settled: 'تسویه‌شده',
  empty: 'بدون فاکتور',
};

export const GEMINI_MODEL = 'gemini-2.5-flash';
