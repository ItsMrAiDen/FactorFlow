import type {
  BackupReason,
  BackupSummary,
  ExportBundle,
  ReceiptImage,
  StoreSnapshot,
} from '../types';
import { idbStore } from './idbStore';
import { downloadTextFile, todayISO } from './format';
import { tr } from './i18n';

/** How many automatic (debounced) backups to keep per owner. */
export const MAX_AUTO_BACKUPS = 10;
/** How many manual / pre-restore / pre-import backups to keep per owner. */
export const MAX_PROTECTED_BACKUPS = 12;

export function snapshotSignature(snapshot: StoreSnapshot, receipts: ReceiptImage[]): string {
  const companies = [...snapshot.companies]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => `${c.id}:${c.updatedAt}`);
  const factors = [...snapshot.factors]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((f) => `${f.id}:${f.updatedAt}:${f.totalAmount}`);
  const payments = [...snapshot.payments]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => `${p.id}:${p.updatedAt}:${p.amount}`);
  const receiptKeys = [...receipts]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((r) => `${r.id}:${r.updatedAt}:${r.sizeBytes}`);

  const text = [...companies, '|', ...factors, '|', ...payments, '|', ...receiptKeys].join('\n');
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  }
  return [
    snapshot.companies.length,
    snapshot.factors.length,
    snapshot.payments.length,
    receipts.length,
    hash.toString(36),
  ].join('-');
}

export interface CreateBackupOptions {
  /** Owner scope ('local' or Firebase uid) to isolate local snapshots across accounts. */
  ownerId?: string;
  /** Include receipt images inside the backup bundle (default true). */
  includeReceipts?: boolean;
  /** Always create a new backup even when the contents match the latest one. */
  force?: boolean;
  /** Where to read receipt images from (defaults to IndexedDB; cloud mode passes Firestore). */
  getReceipts?: () => Promise<ReceiptImage[]>;
}

function normalizeOwner(ownerId?: string): string {
  return ownerId || 'local';
}

function sortNewestFirst(list: BackupSummary[]): BackupSummary[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createBackup(
  snapshot: StoreSnapshot,
  reason: BackupReason,
  options: CreateBackupOptions = {}
): Promise<BackupSummary> {
  const ownerId = normalizeOwner(options.ownerId);
  const includeReceipts = options.includeReceipts ?? true;
  let receipts: ReceiptImage[] | null = [];
  if (includeReceipts) {
    try {
      receipts = options.getReceipts ? await options.getReceipts() : await idbStore.getAllReceipts();
    } catch {
      receipts = null;
    }
  }
  const receiptList = receipts ?? [];
  const signature = snapshotSignature(snapshot, receiptList);

  const existing = await listBackups(ownerId);
  const latest = existing[0];
  if (!options.force && latest && latest.signature === signature) {
    return latest;
  }

  const now = new Date().toISOString();
  const bundle: ExportBundle = {
    app: 'FactorFlow',
    version: 1,
    exportedAt: now,
    companies: snapshot.companies,
    factors: snapshot.factors,
    payments: snapshot.payments,
    ...(receipts ? { receipts } : {}),
  };
  const id = `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const summary: BackupSummary = {
    id,
    ownerId,
    createdAt: now,
    reason,
    companyCount: snapshot.companies.length,
    factorCount: snapshot.factors.length,
    paymentCount: snapshot.payments.length,
    receiptCount: receiptList.length,
    sizeBytes: new Blob([JSON.stringify(bundle)]).size,
    signature,
  };
  await idbStore.putBackup(summary, bundle);
  await pruneBackups(ownerId);
  return summary;
}

/** Keeps the newest N backups per category for the given owner and deletes the rest. */
export async function pruneBackups(ownerId = 'local'): Promise<void> {
  const sorted = await listBackups(ownerId);
  let autoCount = 0;
  let protectedCount = 0;
  const toDelete: string[] = [];
  for (const backup of sorted) {
    if (backup.reason === 'auto') {
      autoCount += 1;
      if (autoCount > MAX_AUTO_BACKUPS) toDelete.push(backup.id);
    } else {
      protectedCount += 1;
      if (protectedCount > MAX_PROTECTED_BACKUPS) toDelete.push(backup.id);
    }
  }
  for (const id of toDelete) {
    await idbStore.deleteBackup(id);
  }
}

/** Backup metadata for the active owner, newest first (bundles are not loaded). */
export async function listBackups(ownerId = 'local'): Promise<BackupSummary[]> {
  const target = normalizeOwner(ownerId);
  const all = await idbStore.listBackupSummaries();
  return sortNewestFirst(all.filter((b) => normalizeOwner(b.ownerId) === target));
}

export async function getBackupBundle(id: string): Promise<ExportBundle | null> {
  return idbStore.getBackupBundle(id);
}

export async function deleteBackup(id: string): Promise<void> {
  await idbStore.deleteBackup(id);
}

export async function downloadBackup(id: string): Promise<void> {
  const bundle = await idbStore.getBackupBundle(id);
  if (!bundle) throw new Error(tr('پشتیبان موردنظر پیدا نشد.', 'Selected backup not found.'));
  downloadTextFile(
    `factorflow-backup-${todayISO()}-${id}.json`,
    JSON.stringify(bundle, null, 2),
    'application/json'
  );
}
