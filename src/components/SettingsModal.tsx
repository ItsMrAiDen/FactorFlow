import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  type BackupReason,
  type BackupSummary,
  type DeletedEntry,
  type DepartmentId,
  type StorageMode,
  type StoreSnapshot,
} from '../types';
import { useCurrency } from '../lib/currency';
import {
  clearStoredPin,
  hasStoredPin,
  isUsingEnvPin,
  isValidPin,
  savePin,
  verifyPin,
} from '../lib/auth';
import { changeAccountPassword, describeAuthError, type CloudUser } from '../lib/cloudAuth';
import {
  AI_PROVIDERS,
  CUSTOM_ENDPOINT_PRESETS,
  getAiConfig,
  getProviderMeta,
  getProviderModel,
  getProviderSummary,
  isAiProviderConfigured,
  isGeminiKeyFromEnv,
  saveAiConfig,
  type AiConfig,
  type AiProviderId,
} from '../lib/aiConfig';
import { describeAiError, testAiConnection } from '../lib/scanner';
import { exportCsv, exportJsonBackup, parseImportBundle } from '../lib/storage';
import { MAX_AUTO_BACKUPS, MAX_PROTECTED_BACKUPS, downloadBackup, listBackups } from '../lib/backups';
import { formatBytes, formatDateTimeShort, formatNumber } from '../lib/format';
import { getBackupReasonLabel, useLang } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { ModalShell } from './ModalShell';

const BACKUP_REASON_STYLES: Record<BackupReason, string> = {
  auto: 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
  manual: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
  'pre-restore': 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'pre-import': 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
};

export type SettingsTab = 'security' | 'ai' | 'backups' | 'trash' | 'sample';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  storageMode: StorageMode;
  cloudAvailable: boolean;
  cloudUser: CloudUser | null;
  pendingSyncCount?: number;
  syncing?: boolean;
  snapshot: StoreSnapshot;
  deletedItems: DeletedEntry[];
  hasSampleData: boolean;
  hasAnyData: boolean;
  backupVersion: number;
  onClose: () => void;
  onSyncNow?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchToCloudAuth: () => void;
  onPinUpdated: () => void;
  onLoadSampleData: () => Promise<void>;
  onClearSampleData: () => Promise<void>;
  onRequestResetStore: () => void;
  onImportBundle: (rawJson: string, replaceExisting: boolean) => Promise<void>;
  onCreateBackup: () => Promise<BackupSummary>;
  onRestoreBackup: (id: string) => Promise<void>;
  onRestoreDeleted: (id: string) => Promise<void>;
  onPermanentDelete: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onConvertCurrency: (mode: 'rial_to_toman' | 'toman_to_rial') => Promise<void>;
}

export function SettingsModal({
  open,
  initialTab = 'security',
  storageMode,
  cloudAvailable,
  cloudUser,
  pendingSyncCount = 0,
  syncing = false,
  snapshot,
  deletedItems,
  hasSampleData,
  hasAnyData,
  backupVersion,
  onClose,
  onSyncNow,
  onSignOut,
  onSwitchToCloudAuth,
  onPinUpdated,
  onLoadSampleData,
  onClearSampleData,
  onRequestResetStore,
  onImportBundle,
  onCreateBackup,
  onRestoreBackup,
  onRestoreDeleted,
  onPermanentDelete,
  onEmptyTrash,
  onConvertCurrency,
}: SettingsModalProps) {
  const { lang, tr } = useLang();
  const { unit, setUnit, formatPrimary } = useCurrency();
  const { preference, setTheme, resetThemeToSystem } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [currencyConfirm, setCurrencyConfirm] = useState<'rial_to_toman' | 'toman_to_rial' | null>(null);
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Local self-backup state
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupBusyId, setBackupBusyId] = useState<string | null>(null);
  const [restoreCandidateId, setRestoreCandidateId] = useState<string | null>(null);

  // Account password change state
  const [curAccountPwd, setCurAccountPwd] = useState('');
  const [newAccountPwd, setNewAccountPwd] = useState('');
  const [confAccountPwd, setConfAccountPwd] = useState('');
  const [accountPwdMsg, setAccountPwdMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [accountBusy, setAccountBusy] = useState(false);

  // Device PIN change state
  const [pinExists, setPinExists] = useState(() => hasStoredPin());
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Multi-provider AI config state
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => getAiConfig());
  const [aiMsg, setAiMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [aiTesting, setAiTesting] = useState(false);

  // Backup/import state
  const [includeReceiptsInExport, setIncludeReceiptsInExport] = useState(true);
  const [replaceOnImport, setReplaceOnImport] = useState(false);
  const [dataMsg, setDataMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const envPin = isUsingEnvPin();
  const envGemini = isGeminiKeyFromEnv();
  const ownerId = cloudUser && storageMode === 'cloud' ? cloudUser.uid : 'local';

  useEffect(() => {
    if (!open) return;
    setCurAccountPwd('');
    setNewAccountPwd('');
    setConfAccountPwd('');
    setAccountPwdMsg(null);
    setPinExists(hasStoredPin());
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMsg(null);
    setAiConfig(getAiConfig());
    setAiMsg(null);
    setAiTesting(false);
    setDataMsg(null);
    setBackupMsg(null);
    setRestoreCandidateId(null);
    setCurrencyConfirm(null);
    setConfirmEmptyTrash(false);
    setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setBackupsLoading(true);
    listBackups(ownerId)
      .then((list) => {
        if (active) setBackups(list);
      })
      .catch(() => {
        if (active) setBackups([]);
      })
      .finally(() => {
        if (active) setBackupsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, backupVersion, ownerId]);

  const refreshBackups = async () => {
    try {
      setBackups(await listBackups(ownerId));
    } catch {
      // Keep the previous list if IndexedDB is temporarily unavailable.
    }
  };

  const handleManualBackup = async () => {
    setCreatingBackup(true);
    setBackupMsg(null);
    try {
      const result = await onCreateBackup();
      await refreshBackups();
      setBackupMsg({
        kind: 'ok',
        text: tr(
          `پشتیبان دستی ثبت شد: ${formatNumber(result.factorCount)} فاکتور، ${formatNumber(result.paymentCount)} پرداخت و ${formatNumber(result.receiptCount)} رسید (${formatBytes(result.sizeBytes)}).`,
          `Manual snapshot created: ${formatNumber(result.factorCount)} factors, ${formatNumber(result.paymentCount)} payments, and ${formatNumber(result.receiptCount)} receipts (${formatBytes(result.sizeBytes)}).`
        ),
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('ثبت پشتیبان ناموفق بود.', 'Snapshot creation failed.'),
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadStoredBackup = async (backup: BackupSummary) => {
    setBackupBusyId(backup.id);
    setBackupMsg(null);
    try {
      await downloadBackup(backup.id);
      setBackupMsg({
        kind: 'ok',
        text: tr('فایل JSON پشتیبان دانلود شد.', 'Backup JSON downloaded.'),
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('دانلود پشتیبان ناموفق بود.', 'Backup download failed.'),
      });
    } finally {
      setBackupBusyId(null);
    }
  };

  const handleConfirmRestore = async (backup: BackupSummary) => {
    setBackupBusyId(backup.id);
    setBackupMsg(null);
    try {
      await onRestoreBackup(backup.id);
      await refreshBackups();
      setRestoreCandidateId(null);
      setBackupMsg({
        kind: 'ok',
        text: tr(
          'داده‌ها از پشتیبان انتخاب‌شده بازیابی شد. وضعیت قبلی هم به‌عنوان پشتیبان «پیش از بازیابی» ذخیره شد.',
          'Restored from the selected backup. Previous state was saved automatically as a pre-restore snapshot.'
        ),
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('بازیابی پشتیبان ناموفق بود.', 'Restore failed.'),
      });
    } finally {
      setBackupBusyId(null);
    }
  };

  const backupWorking = creatingBackup || backupBusyId !== null;

  const handleAccountPasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setAccountPwdMsg(null);
    if (!curAccountPwd) {
      setAccountPwdMsg({
        kind: 'err',
        text: tr('رمز عبور فعلی را وارد کنید.', 'Enter your current password.'),
      });
      return;
    }
    if (newAccountPwd.length < 6) {
      setAccountPwdMsg({
        kind: 'err',
        text: tr('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', 'New password must be at least 6 characters.'),
      });
      return;
    }
    if (newAccountPwd !== confAccountPwd) {
      setAccountPwdMsg({
        kind: 'err',
        text: tr('رمز جدید و تکرار آن یکسان نیستند.', 'New passwords do not match.'),
      });
      return;
    }
    setAccountBusy(true);
    try {
      await changeAccountPassword(curAccountPwd, newAccountPwd);
      setCurAccountPwd('');
      setNewAccountPwd('');
      setConfAccountPwd('');
      setAccountPwdMsg({
        kind: 'ok',
        text: tr('رمز عبور حساب با موفقیت تغییر یافت.', 'Account password updated successfully.'),
      });
    } catch (err) {
      setAccountPwdMsg({ kind: 'err', text: describeAuthError(err) });
    } finally {
      setAccountBusy(false);
    }
  };

  const handlePinChange = async (e: FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (envPin) {
      setPinMsg({
        kind: 'err',
        text: tr(
          'رمز توسط VITE_APP_PIN در فایل .env قفل شده است.',
          'PIN is locked via VITE_APP_PIN in environment variables.'
        ),
      });
      return;
    }
    if (!isValidPin(newPin)) {
      setPinMsg({
        kind: 'err',
        text: tr('پین جدید باید ۴ تا ۶ رقمی باشد.', 'New PIN must be 4 to 6 digits.'),
      });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMsg({
        kind: 'err',
        text: tr('پین جدید و تأیید آن یکسان نیستند.', 'PIN and confirmation do not match.'),
      });
      return;
    }
    if (pinExists) {
      const ok = await verifyPin(currentPin);
      if (!ok) {
        setPinMsg({
          kind: 'err',
          text: tr('پین فعلی نادرست است.', 'Current PIN is incorrect.'),
        });
        return;
      }
    }
    await savePin(newPin);
    setPinExists(true);
    onPinUpdated();
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMsg({
      kind: 'ok',
      text: tr('قفل پین روی این دستگاه ذخیره شد.', 'Device PIN lock saved.'),
    });
  };

  const handleRemovePin = () => {
    clearStoredPin();
    setPinExists(false);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    onPinUpdated();
    setPinMsg({
      kind: 'ok',
      text: tr('قفل پین از این دستگاه برداشته شد.', 'Device PIN lock removed.'),
    });
  };

  const handleSaveAiConfig = (e: FormEvent) => {
    e.preventDefault();
    saveAiConfig(aiConfig);
    const meta = getProviderMeta(aiConfig.provider);
    setAiMsg({
      kind: 'ok',
      text: tr(
        `تنظیمات هوش مصنوعی ذخیره شد (فعال: ${meta.shortName}).`,
        `AI settings saved on this device (active: ${meta.shortName}).`
      ),
    });
  };

  const handleTestAi = async () => {
    setAiTesting(true);
    setAiMsg(null);
    try {
      saveAiConfig(aiConfig);
      const res = await testAiConnection(aiConfig);
      setAiMsg({
        kind: 'ok',
        text: tr(
          `اتصال موفق! مدل «${res.model}» آماده تحلیل فاکتورهاست.`,
          `Connected! Model "${res.model}" is ready to parse invoices.`
        ),
      });
    } catch (err) {
      setAiMsg({
        kind: 'err',
        text: describeAiError(err),
      });
    } finally {
      setAiTesting(false);
    }
  };

  const selectAiProvider = (id: AiProviderId) => {
    setAiConfig((prev) => ({ ...prev, provider: id }));
    setAiMsg(null);
  };

  const handleExportJson = async () => {
    setBusy(true);
    setDataMsg(null);
    try {
      await exportJsonBackup(snapshot, includeReceiptsInExport);
      setDataMsg({ kind: 'ok', text: tr('پشتیبان JSON دانلود شد.', 'JSON backup downloaded.') });
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('خروجی گرفتن ناموفق بود.', 'Export failed.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setDataMsg(null);
    try {
      const text = await file.text();
      const bundle = parseImportBundle(text);
      await onImportBundle(text, replaceOnImport);
      setDataMsg({
        kind: 'ok',
        text: tr(
          `${formatNumber(bundle.companies.length)} شرکت، ${formatNumber(bundle.factors.length)} فاکتور و ${formatNumber(bundle.payments.length)} پرداخت وارد شد.`,
          `Imported ${formatNumber(bundle.companies.length)} companies, ${formatNumber(bundle.factors.length)} factors, and ${formatNumber(bundle.payments.length)} payments.`
        ),
      });
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('ورود اطلاعات ناموفق بود.', 'Import failed.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = (scope: DepartmentId | 'all') => {
    exportCsv(snapshot, scope);
    setDataMsg({ kind: 'ok', text: tr('فایل CSV دانلود شد.', 'CSV file downloaded.') });
  };

  const handleToggleSample = async () => {
    setBusy(true);
    setDataMsg(null);
    try {
      if (hasSampleData) {
        await onClearSampleData();
        setDataMsg({ kind: 'ok', text: tr('داده‌های نمونه حذف شد.', 'Sample data removed.') });
      } else {
        await onLoadSampleData();
        setDataMsg({
          kind: 'ok',
          text: tr(
            'داده‌های نمونه داروخانه برای هر دو بخش بارگذاری شد.',
            'Sample drugstore data loaded for both departments.'
          ),
        });
      }
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('عملیات ناموفق بود.', 'Action failed.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof KeyRound; badge?: number }> = [
    { id: 'security', label: tr('حساب و امنیت', 'Account & Security'), icon: KeyRound },
    { id: 'ai', label: tr('هوش مصنوعی', 'AI Scanner'), icon: Sparkles },
    { id: 'backups', label: tr('پشتیبان و واحد پول', 'Backups & Currency'), icon: Database },
    {
      id: 'trash',
      label: tr('حذف‌شده‌های اخیر', 'Recently Deleted'),
      icon: Trash2,
      badge: deletedItems.length || undefined,
    },
    { id: 'sample', label: tr('داده آزمایشی و بازنشانی', 'Test Data & Reset'), icon: ShieldCheck },
  ];

  return (
    <ModalShell
      open={open}
      titleId="settings-modal-title"
      title={tr('تنظیمات و پشتیبان‌گیری', 'Settings & Backups')}
      subtitle={tr(
        'مدیریت حساب کاربری، قفل پین، سرویس‌های هوش مصنوعی، پشتیبان‌ها و خروجی اکسل.',
        'Manage your account, device PIN lock, AI providers, backups, and CSV exports.'
      )}
      maxWidthClass="max-w-2xl"
      busy={busy || backupWorking || accountBusy}
      onClose={onClose}
      icon={
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-slate-800">
          <Settings className="h-4 w-4" />
        </div>
      }
    >
      {/* Tab Bar */}
      <div className="border-b border-slate-200 bg-white px-4 pt-3 dark:border-slate-800 dark:bg-slate-900 sm:px-5">
        <div
          role="tablist"
          aria-label={tr('بخش‌های تنظیمات', 'Settings sections')}
          className="grid grid-cols-2 gap-1.5 pb-3 sm:flex sm:flex-wrap sm:gap-2"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-teal-600'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/25 text-white'
                        : 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                    }`}
                  >
                    {formatNumber(tab.badge)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5">
        {activeTab === 'security' && (
          <>
            {/* Account / Storage Mode Card */}
            {storageMode === 'cloud' && cloudUser ? (
              <section className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900/70 dark:bg-teal-950/35">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-teal-600">
                      <Cloud className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 text-xs leading-6">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {cloudUser.displayName || tr('حساب همگام‌سازی ابری', 'Cloud Sync Account')}
                      </div>
                      <div className="truncate text-slate-600 dark:text-slate-300" dir="ltr">
                        {cloudUser.email}
                      </div>
                      <p className="mt-0.5 text-teal-800 dark:text-teal-300">
                        {pendingSyncCount > 0
                          ? tr(
                              `${formatNumber(pendingSyncCount)} تغییر آفلاین در انتظار همگام‌سازی است.`,
                              `${formatNumber(pendingSyncCount)} offline changes queued for sync.`
                            )
                          : tr(
                              'همگام‌سازی خصوصی بین گوشی و لپ‌تاپ فعال است (آفلاین و آنلاین).',
                              'Private multi-device sync is active (works online and offline).'
                            )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onSyncNow && (
                      <button
                        type="button"
                        disabled={syncing || accountBusy}
                        onClick={() => void onSyncNow()}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-50 disabled:opacity-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        <span>
                          {syncing ? tr('در حال همگام‌سازی...', 'Syncing...') : tr('همگام‌سازی الان', 'Sync Now')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={accountBusy}
                      onClick={() => void onSignOut()}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-800/80 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/60"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{tr('خروج از حساب', 'Sign Out')}</span>
                    </button>
                  </div>
                </div>

                {/* Change Account Password */}
                <form
                  onSubmit={(e) => void handleAccountPasswordChange(e)}
                  className="mt-4 space-y-3 border-t border-teal-200/80 pt-3.5 dark:border-teal-900/60"
                >
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {tr('تغییر رمز عبور حساب', 'Change Account Password')}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="set-acc-cur"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tr('رمز فعلی', 'Current Password')}
                      </label>
                      <input
                        id="set-acc-cur"
                        type="password"
                        dir="ltr"
                        value={curAccountPwd}
                        onChange={(e) => setCurAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-acc-new"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tr('رمز جدید (حداقل ۶ کاراکتر)', 'New Password (min 6 chars)')}
                      </label>
                      <input
                        id="set-acc-new"
                        type="password"
                        dir="ltr"
                        value={newAccountPwd}
                        onChange={(e) => setNewAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-acc-conf"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tr('تکرار رمز جدید', 'Confirm New Password')}
                      </label>
                      <input
                        id="set-acc-conf"
                        type="password"
                        dir="ltr"
                        value={confAccountPwd}
                        onChange={(e) => setConfAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="status" aria-live="polite" className="text-xs font-medium">
                      {accountPwdMsg && (
                        <span
                          className={
                            accountPwdMsg.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                          }
                        >
                          {accountPwdMsg.text}
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={accountBusy}
                      className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      {accountBusy
                        ? tr('در حال ذخیره...', 'Saving...')
                        : tr('تغییر رمز عبور', 'Update Password')}
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
                  <div className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      {tr('حالت محلی فعال است (IndexedDB)', 'Local Mode Active (IndexedDB)')}
                    </div>
                    <p className="mt-0.5">
                      {tr(
                        'داده‌ها بدون نیاز به اینترنت فقط در مرورگر همین دستگاه ذخیره می‌شوند.',
                        'Data is stored privately offline in this browser only.'
                      )}
                    </p>
                  </div>
                </div>
                {cloudAvailable && (
                  <button
                    type="button"
                    onClick={onSwitchToCloudAuth}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    <span>{tr('ورود یا ساخت حساب ابری', 'Sign In or Create Cloud Account')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick Device PIN Section */}
            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {cloudUser
                      ? tr('قفل پین سریع این دستگاه (اختیاری)', 'Device PIN Lock (Optional)')
                      : tr('تغییر رمز پین', 'Change Device PIN')}
                  </h3>
                </div>
                {cloudUser && pinExists && !envPin && (
                  <button
                    type="button"
                    onClick={handleRemovePin}
                    className="text-xs font-semibold text-red-700 hover:underline dark:text-red-400"
                  >
                    {tr('حذف قفل پین', 'Remove PIN Lock')}
                  </button>
                )}
              </div>
              {cloudUser && !pinExists && !envPin && (
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {tr(
                    'می‌توانید برای قفل کردن سریع صفحه روی این دستگاه یک پین ۴ تا ۶ رقمی بگذارید تا همکاران بدون خروج از حساب نتوانند فاکتورها را ببینند.',
                    'Set an optional 4–6 digit PIN to quickly lock this screen without signing out of your cloud account.'
                  )}
                </p>
              )}
              {envPin ? (
                <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  {tr(
                    'رمز پین از طریق VITE_APP_PIN در تنظیمات محیط اجرا قفل شده است.',
                    'PIN is locked via VITE_APP_PIN in environment settings.'
                  )}
                </p>
              ) : (
                <form onSubmit={(e) => void handlePinChange(e)} className="mt-3 space-y-3">
                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      pinExists ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                    }`}
                  >
                    {pinExists && (
                      <div>
                        <label
                          htmlFor="set-cur-pin"
                          className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          {tr('پین فعلی', 'Current PIN')}
                        </label>
                        <input
                          id="set-cur-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={currentPin}
                          onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                          placeholder="••••"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                        />
                      </div>
                    )}
                    <div>
                      <label
                        htmlFor="set-new-pin"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {pinExists
                          ? tr('پین جدید (۴ تا ۶ رقم)', 'New PIN (4–6 digits)')
                          : tr('پین ۴ تا ۶ رقمی', '4–6 Digit PIN')}
                      </label>
                      <input
                        id="set-new-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-conf-pin"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tr('تأیید پین', 'Confirm PIN')}
                      </label>
                      <input
                        id="set-conf-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="status" aria-live="polite" className="text-xs font-medium">
                      {pinMsg && (
                        <span className={pinMsg.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                          {pinMsg.text}
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      {pinExists
                        ? tr('به‌روزرسانی پین', 'Update PIN')
                        : tr('فعال‌سازی قفل پین', 'Enable PIN Lock')}
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Appearance Theme Card */}
            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tr('ظاهر و تم برنامه', 'Appearance & Theme')}
                  </h3>
                  <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {tr(
                      'حالت روشن، تیره یا هماهنگ با تنظیمات دستگاه را انتخاب کنید.',
                      'Choose Light, Dark, or follow your device system theme automatically.'
                    )}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label={tr('انتخاب تم نمایش', 'Select display theme')}
                  className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    aria-pressed={preference === 'light'}
                    onClick={() => setTheme('light')}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      preference === 'light'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>{tr('روشن', 'Light')}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={preference === 'dark'}
                    onClick={() => setTheme('dark')}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      preference === 'dark'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>{tr('تیره', 'Dark')}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={preference === 'system'}
                    onClick={resetThemeToSystem}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      preference === 'system'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>{tr('سیستم', 'System')}</span>
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'ai' && (() => {
          const activeMeta = getProviderMeta(aiConfig.provider);
          const activeInfo = getProviderSummary(activeMeta, lang);
          const activeKey = aiConfig.keys[aiConfig.provider] ?? '';
          const activeModel = aiConfig.models[aiConfig.provider] ?? activeMeta.defaultModel;

          return (
            <section className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tr('ارائه‌دهنده هوش مصنوعی (تحلیل متن و عکس)', 'AI Provider Settings (Text & Photo)')}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {tr(
                    'همه کلیدها و تنظیمات فقط در مرورگر همین دستگاه ذخیره می‌شوند. برای صرفه‌جویی در سهمیه و سرعت بالا روی فاکتورهای زیاد، می‌توانید متن کپی‌شده یا خروجی OCR را با مدل‌های رایگان متنی تحلیل کنید.',
                    'Keys stay strictly on this device. For high-volume invoices with generous free quotas, pick a lightweight text-focused provider and paste scanned text or OCR output.'
                  )}
                </p>
              </div>

              {/* Provider Selector Grid */}
              <div
                role="radiogroup"
                aria-label={tr('انتخاب سرویس هوش مصنوعی', 'Select AI provider')}
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {AI_PROVIDERS.map((p) => {
                  const selected = aiConfig.provider === p.id;
                  const configured = isAiProviderConfigured(aiConfig, p.id);
                  const info = getProviderSummary(p, lang);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => selectAiProvider(p.id)}
                      className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-start transition-colors cursor-pointer ${
                        selected
                          ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-500/40 dark:border-teal-500 dark:bg-teal-950/40'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {p.shortName}
                        </span>
                        {configured && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {tr('فعال', 'Ready')}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                        {info.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Provider Configuration Form */}
              <form
                onSubmit={handleSaveAiConfig}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activeMeta.name}
                    </h4>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                      {activeInfo.summary}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {activeInfo.region}
                    </p>
                  </div>
                  <a
                    href={activeMeta.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                  >
                    <span>{activeMeta.docsLabel}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {activeMeta.id === 'gemini' && envGemini && (
                  <p className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                    {tr('یک کلید محیطی', 'An environment key')} (
                    <code className="font-mono">VITE_GEMINI_API_KEY</code>){' '}
                    {tr(
                      'فعال است. وارد کردن کلید در زیر، آن را روی این دستگاه جایگزین می‌کند.',
                      'is active. Saving a key below overrides it on this device.'
                    )}
                  </p>
                )}

                {activeMeta.id === 'custom' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {tr('پیش‌تنظیم سریع:', 'Quick Presets:')}
                      </span>
                      {CUSTOM_ENDPOINT_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setAiConfig((prev) => ({
                              ...prev,
                              customBaseUrl: preset.baseUrl,
                              models: { ...prev.models, custom: preset.model },
                            }));
                            setAiMsg(null);
                          }}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-600 dark:hover:bg-teal-950/60 dark:hover:text-teal-200"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label
                        htmlFor="settings-ai-baseurl"
                        className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {tr('آدرس پایه (OpenAI-Compatible Base URL)', 'Base URL (OpenAI-Compatible)')}
                      </label>
                      <input
                        id="settings-ai-baseurl"
                        type="url"
                        dir="ltr"
                        value={aiConfig.customBaseUrl}
                        onChange={(e) =>
                          setAiConfig((prev) => ({ ...prev, customBaseUrl: e.target.value }))
                        }
                        placeholder="http://localhost:11434/v1"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-start font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-ai-key"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {activeMeta.keyOptional
                        ? tr('کلید API (اختیاری)', 'API Key (optional)')
                        : tr('کلید API', 'API Key')}
                    </label>
                    <input
                      id="settings-ai-key"
                      type="password"
                      dir="ltr"
                      value={activeKey}
                      onChange={(e) =>
                        setAiConfig((prev) => ({
                          ...prev,
                          keys: { ...prev.keys, [activeMeta.id]: e.target.value },
                        }))
                      }
                      placeholder={activeMeta.keyPlaceholder}
                      autoComplete="off"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-start font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-ai-model"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {tr('شناسه مدل (Model ID)', 'Model ID')}
                    </label>
                    <input
                      id="settings-ai-model"
                      type="text"
                      dir="ltr"
                      value={activeModel}
                      onChange={(e) =>
                        setAiConfig((prev) => ({
                          ...prev,
                          models: { ...prev.models, [activeMeta.id]: e.target.value },
                        }))
                      }
                      placeholder={activeMeta.modelPlaceholder}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-start font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    {tr('ذخیره و فعال‌سازی', 'Save & Activate')}
                  </button>
                  <button
                    type="button"
                    id="settings-ai-test-btn"
                    onClick={() => void handleTestAi()}
                    disabled={aiTesting}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {aiTesting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{tr('تست اتصال', 'Test Connection')}</span>
                  </button>
                  {activeModel !== activeMeta.defaultModel && (
                    <button
                      type="button"
                      onClick={() =>
                        setAiConfig((prev) => ({
                          ...prev,
                          models: {
                            ...prev.models,
                            [activeMeta.id]: activeMeta.defaultModel,
                          },
                        }))
                      }
                      className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {tr('بازگشت به مدل پیش‌فرض', 'Reset model')} ({getProviderModel({ ...aiConfig, models: {} }, activeMeta.id)})
                    </button>
                  )}
                </div>

                {aiMsg && (
                  <p
                    role="status"
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      aiMsg.kind === 'ok'
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {aiMsg.text}
                  </p>
                )}
              </form>
            </section>
          );
        })()}

        {activeTab === 'backups' && (
          <>
            {/* Currency Unit & Account Rial->Toman Conversion Fixer */}
            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/70 dark:bg-amber-950/25">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {tr('واحد نمایش / ورود (تومان ↔ ریال)', 'Currency Unit (Toman ↔ Rial)')}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {tr(
                      'تغییر واحد فقط نحوه نمایش و ورود را عوض می‌کند؛ ارقام ذخیره‌شده بدون تغییر می‌مانند.',
                      'Switching this unit changes how amounts are displayed and typed without modifying stored numbers.'
                    )}
                  </p>
                </div>
                <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    aria-pressed={unit === 'toman'}
                    onClick={() => setUnit('toman')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      unit === 'toman'
                        ? 'bg-white text-teal-800 shadow-xs dark:bg-slate-800 dark:text-teal-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tr('تومان', 'Toman')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={unit === 'rial'}
                    onClick={() => setUnit('rial')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      unit === 'rial'
                        ? 'bg-white text-amber-800 shadow-xs dark:bg-slate-800 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tr('ریال', 'Rial')}
                  </button>
                </div>
              </div>

              <div className="mt-3 border-t border-amber-200/70 pt-3 dark:border-amber-900/60">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {tr(
                    'اصلاح حسابی که اشتباهاً به ریال وارد شده (تقسیم همه مبالغ بر ۱۰)',
                    'Fix Account Entered in Rial (Convert Existing Data ÷ 10)'
                  )}
                </h4>
                <p className="mt-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                  {tr(
                    'اگر فاکتورها و پرداخت‌های این حساب قبلاً با یک صفر اضافه (ریال) وارد شده‌اند، این دکمه همه مبالغ را بر ۱۰ تقسیم می‌کند تا درست به تومان ثبت شوند. پیش از تبدیل، پشتیبان ایمنی خودکار ذخیره می‌شود.',
                    'If factors and payments were entered with an extra zero (in Rial), divide every stored amount by 10 to convert them cleanly to Toman. A safety snapshot is automatically saved first.'
                  )}
                </p>

                {!currencyConfirm ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      id="settings-convert-rial-to-toman"
                      disabled={busy || (snapshot.factors.length === 0 && snapshot.payments.length === 0)}
                      onClick={() => setCurrencyConfirm('rial_to_toman')}
                      className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
                    >
                      {tr('تبدیل ریال به تومان (÷ ۱۰)', 'Convert Rial → Toman (÷ 10)')}
                    </button>
                    <button
                      type="button"
                      disabled={busy || (snapshot.factors.length === 0 && snapshot.payments.length === 0)}
                      onClick={() => setCurrencyConfirm('toman_to_rial')}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {tr('تبدیل معکوس (× ۱۰)', 'Reverse Convert (× 10)')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5 rounded-lg border border-amber-300 bg-white p-3 text-xs dark:border-amber-700 dark:bg-slate-900">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {currencyConfirm === 'rial_to_toman'
                        ? tr(
                            `آیا مطمئنید؟ همه ${formatNumber(snapshot.factors.length)} فاکتور و ${formatNumber(snapshot.payments.length)} پرداخت بر ۱۰ تقسیم می‌شوند (یک صفر حذف می‌شود).`,
                            `Confirm: Divide all ${snapshot.factors.length} factors and ${snapshot.payments.length} payments by 10 (removes one trailing zero).`
                          )
                        : tr(
                            `آیا مطمئنید؟ همه ${formatNumber(snapshot.factors.length)} فاکتور و ${formatNumber(snapshot.payments.length)} پرداخت در ۱۰ ضرب می‌شوند.`,
                            `Confirm: Multiply all ${snapshot.factors.length} factors and ${snapshot.payments.length} payments by 10.`
                          )}
                    </p>
                    {snapshot.factors[0] && (
                      <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {tr('نمونه:', 'Example:')} {formatPrimary(snapshot.factors[0].totalAmount)} →{' '}
                        {formatPrimary(
                          currencyConfirm === 'rial_to_toman'
                            ? Math.round(snapshot.factors[0].totalAmount / 10)
                            : Math.round(snapshot.factors[0].totalAmount * 10)
                        )}
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setDataMsg(null);
                          try {
                            await onConvertCurrency(currencyConfirm);
                            setCurrencyConfirm(null);
                            setDataMsg({
                              kind: 'ok',
                              text:
                                currencyConfirm === 'rial_to_toman'
                                  ? tr(
                                      'همه مبالغ با موفقیت بر ۱۰ تقسیم و به تومان اصلاح شدند (پشتیبان ایمنی قبل از تغییر ذخیره شد).',
                                      'Converted all amounts from Rial to Toman (÷ 10). Pre-conversion backup saved.'
                                    )
                                  : tr(
                                      'همه مبالغ در ۱۰ ضرب شدند (پشتیبان ایمنی قبل از تغییر ذخیره شد).',
                                      'Multiplied all amounts by 10. Pre-conversion backup saved.'
                                    ),
                            });
                          } catch (err) {
                            setDataMsg({
                              kind: 'err',
                              text: err instanceof Error ? err.message : tr('تبدیل ناموفق بود.', 'Conversion failed.'),
                            });
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        {tr('بله، انجام شود', 'Yes, Convert Now')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setCurrencyConfirm(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {tr('انصراف', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Local Self-Backup Section */}
            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {tr('پشتیبان‌های خودکار درون مرورگر', 'Automatic Browser Snapshots')}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {tr(
                      `تا ${formatNumber(MAX_AUTO_BACKUPS)} پشتیبان خودکار و ${formatNumber(MAX_PROTECTED_BACKUPS)} پشتیبان دستی/ایمنی به‌صورت خودکار نگهداری می‌شوند.`,
                      `Up to ${MAX_AUTO_BACKUPS} automatic and ${MAX_PROTECTED_BACKUPS} protected/manual snapshots are kept safely in this browser.`
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={backupWorking || busy}
                  onClick={() => void handleManualBackup()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {creatingBackup
                    ? tr('در حال ثبت...', 'Saving...')
                    : tr('ثبت پشتیبان دستی', 'Create Snapshot')}
                </button>
              </div>

              <div className="mt-3">
                {backupsLoading && backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                    {tr('در حال خواندن پشتیبان‌ها...', 'Loading snapshots...')}
                  </div>
                ) : backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs leading-5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                    {tr(
                      'هنوز پشتیبانی ثبت نشده است. با ثبت اولین شرکت یا فاکتور، پشتیبان خودکار ساخته می‌شود.',
                      'No snapshots saved yet. An automatic snapshot is created once you add your first company or factor.'
                    )}
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {backups.map((backup) => {
                      const isBusy = backupBusyId === backup.id;
                      const confirming = restoreCandidateId === backup.id;
                      return (
                        <li
                          key={backup.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${BACKUP_REASON_STYLES[backup.reason]}`}
                                >
                                  {getBackupReasonLabel(backup.reason, lang)}
                                </span>
                                <span className="text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-100">
                                  {formatDateTimeShort(backup.createdAt)}
                                </span>
                              </div>
                              <div className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                                {formatNumber(backup.companyCount)} {tr('شرکت', 'companies')} ·{' '}
                                {formatNumber(backup.factorCount)} {tr('فاکتور', 'factors')} ·{' '}
                                {formatNumber(backup.paymentCount)} {tr('پرداخت', 'payments')} ·{' '}
                                {formatNumber(backup.receiptCount)} {tr('رسید', 'receipts')} ·{' '}
                                {formatBytes(backup.sizeBytes)}
                              </div>
                            </div>

                            {!confirming && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={backupWorking || busy}
                                  onClick={() => void handleDownloadStoredBackup(backup)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  {tr('دانلود', 'Download')}
                                </button>
                                <button
                                  type="button"
                                  disabled={backupWorking || busy}
                                  onClick={() => setRestoreCandidateId(backup.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  {tr('بازیابی', 'Restore')}
                                </button>
                              </div>
                            )}
                          </div>

                          {confirming && (
                            <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
                              <p>
                                {tr(
                                  `همه داده‌های فعلی با این نسخه (${formatNumber(backup.factorCount)} فاکتور) جایگزین می‌شوند. پیش از آن یک پشتیبان «پیش از بازیابی» گرفته می‌شود.`,
                                  `All current data will be replaced with this snapshot (${formatNumber(backup.factorCount)} factors). A pre-restore snapshot will be saved first.`
                                )}
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmRestore(backup)}
                                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                                >
                                  {isBusy
                                    ? tr('در حال بازیابی...', 'Restoring...')
                                    : tr('بله، بازیابی کن', 'Yes, Restore')}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setRestoreCandidateId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                  {tr('انصراف', 'Cancel')}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {backupMsg && (
                  <div
                    role="status"
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                      backupMsg.kind === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300'
                    }`}
                  >
                    {backupMsg.text}
                  </div>
                )}
              </div>
            </section>

            {/* File Export / Import & CSV */}
            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('خروجی فایل و اکسل (JSON / CSV)', 'File Backup & Spreadsheet Export (JSON / CSV)')}
                </h3>
              </div>

              <div className="mt-3 space-y-3">
                <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={includeReceiptsInExport}
                        onChange={(e) => setIncludeReceiptsInExport(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                      />
                      {tr(
                        'شامل کردن عکس‌های رسید در پشتیبان JSON',
                        'Include receipt photos in JSON backup'
                      )}
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleExportJson()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {tr('خروجی پشتیبان (JSON)', 'Export Backup (JSON)')}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={replaceOnImport}
                        onChange={(e) => setReplaceOnImport(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-red-600"
                      />
                      {tr(
                        'جایگزینی کامل داده‌های فعلی هنگام ورود',
                        'Replace all existing store data on import'
                      )}
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => void handleImportFile(e)}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {tr('ورود پشتیبان (JSON)', 'Import Backup (JSON)')}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    {tr('خروجی CSV (Excel / Google Sheets)', 'Export CSV (Excel / Google Sheets)')}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportCsv('medicine')}
                      className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
                    >
                      {tr('CSV بخش دارو', 'Medicine CSV')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('cosmetics')}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                    >
                      {tr('CSV بخش آرایشی و بهداشتی', 'Cosmetics CSV')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('all')}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {tr('CSV کل فروشگاه', 'Full Store CSV')}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'trash' && (
          <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tr('حذف‌شده‌های اخیر (سطل زباله)', 'Recently Deleted')}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                  {tr(
                    'هر شرکت، فاکتور یا پرداختی که حذف می‌کنید ابتدا به این بخش می‌آید تا بتوانید آن را بازیابی یا برای همیشه حذف کنید.',
                    'Deleted companies, factors, and settlements land here first so you can restore or permanently delete them anytime.'
                  )}
                </p>
              </div>
              {deletedItems.length > 0 && !confirmEmptyTrash && (
                <button
                  type="button"
                  disabled={trashBusyId !== null}
                  onClick={() => setConfirmEmptyTrash(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{tr('خالی‌کردن سطل زباله', 'Empty Trash')}</span>
                </button>
              )}
            </div>

            {confirmEmptyTrash && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
                <span className="font-semibold">
                  {tr(
                    `همه ${formatNumber(deletedItems.length)} مورد برای همیشه پاک شوند؟`,
                    `Permanently delete all ${deletedItems.length} item(s)?`
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={trashBusyId !== null}
                    onClick={async () => {
                      setTrashBusyId('all');
                      try {
                        await onEmptyTrash();
                        setConfirmEmptyTrash(false);
                      } finally {
                        setTrashBusyId(null);
                      }
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-700"
                  >
                    {tr('بله، پاک شوند', 'Delete Permanently')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {tr('انصراف', 'Cancel')}
                  </button>
                </div>
              </div>
            )}

            {deletedItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                {tr('سطل زباله خالی است.', 'Recently Deleted is empty.')}
              </div>
            ) : (
              <ul className="space-y-2">
                {deletedItems.map((entry) => {
                  const isBusy = trashBusyId === entry.id || trashBusyId === 'all';
                  const kindLabel =
                    entry.kind === 'company'
                      ? tr('شرکت', 'Company')
                      : entry.kind === 'factor'
                        ? tr('فاکتور', 'Factor')
                        : tr('پرداخت تسویه', 'Settlement');
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                            {kindLabel}
                          </span>
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {entry.label}
                          </span>
                        </div>
                        {entry.detail && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                            {entry.detail}
                          </p>
                        )}
                        <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                          {tr('حذف‌شده در:', 'Deleted:')} {formatDateTimeShort(entry.deletedAt)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setTrashBusyId(entry.id);
                            try {
                              await onRestoreDeleted(entry.id);
                            } finally {
                              setTrashBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{tr('بازیابی', 'Restore')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setTrashBusyId(entry.id);
                            try {
                              await onPermanentDelete(entry.id);
                            } finally {
                              setTrashBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/70 dark:bg-slate-900 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{tr('حذف دائمی', 'Delete')}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {activeTab === 'sample' && (
          <div className="space-y-4">
            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('داده‌های نمونه داروخانه', 'Sample Drugstore Data')}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  {hasSampleData
                    ? tr(
                        'تأمین‌کنندگان و فاکتورهای نمایشی هم‌اکنون بارگذاری شده‌اند. هر زمان بخواهید می‌توانید بدون تأثیر روی اطلاعات واقعی آن‌ها را حذف کنید.',
                        'Sample suppliers and factors are loaded. Clear them anytime without affecting your own entries.'
                      )
                    : tr(
                        'تأمین‌کنندگان، فاکتورها و تسویه‌های نمونه واقعی بخش دارو و آرایشی را بارگذاری کنید تا FactorFlow را آزمایش کنید.',
                        'Load realistic suppliers, factors, and payments across Medicine and Cosmetics to test FactorFlow right away.'
                      )}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleSample()}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 ${
                  hasSampleData
                    ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/60'
                    : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60'
                }`}
              >
                {hasSampleData ? (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    {tr('پاک کردن داده‌های نمونه', 'Clear Sample Data')}
                  </>
                ) : (
                  <>
                    <Database className="h-3.5 w-3.5" />
                    {tr('بارگذاری داده‌های نمونه', 'Load Sample Data')}
                  </>
                )}
              </button>
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/40 p-4 dark:border-red-900/70 dark:bg-red-950/25 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('بازنشانی کامل و بازگشت به حالت خالی', 'Reset App to Clean Default')}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  {tr(
                    'همه شرکت‌ها، فاکتورها، پرداخت‌ها و عکس‌های رسید (شامل داده‌های آزمایشی دستی) را پاک می‌کند تا برنامه دوباره تمیز و آماده ثبت واقعی شود. پیش از پاکسازی یک نسخه پشتیبان خودکار ذخیره می‌شود.',
                    'Removes all companies, factors, payments, and receipts (including manual test entries) so the app starts clean and empty again. An automatic safety snapshot is saved first.'
                  )}
                </p>
              </div>
              <button
                type="button"
                id="settings-reset-store-btn"
                disabled={busy || !hasAnyData}
                onClick={() => {
                  onClose();
                  onRequestResetStore();
                }}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {tr('حذف همه داده‌ها (پیش‌فرض)', 'Reset Store Data')}
              </button>
            </section>
          </div>
        )}

        {dataMsg && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              dataMsg.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            {dataMsg.text}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
