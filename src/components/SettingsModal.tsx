import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BACKUP_REASON_LABELS,
  GEMINI_MODEL,
  type BackupReason,
  type BackupSummary,
  type DepartmentId,
  type StorageMode,
  type StoreSnapshot,
} from '../types';
import {
  clearStoredPin,
  hasStoredPin,
  isUsingEnvPin,
  isValidPin,
  savePin,
  verifyPin,
} from '../lib/auth';
import { changeAccountPassword, describeAuthError, type CloudUser } from '../lib/cloudAuth';
import { getRawLocalGeminiKey, isGeminiKeyFromEnv, saveGeminiKey } from '../lib/scanner';
import { exportCsv, exportJsonBackup, parseImportBundle } from '../lib/storage';
import { MAX_AUTO_BACKUPS, MAX_PROTECTED_BACKUPS, downloadBackup, listBackups } from '../lib/backups';
import { formatBytes, formatDateTimeShort, formatNumber } from '../lib/format';
import { ModalShell } from './ModalShell';

const BACKUP_REASON_STYLES: Record<BackupReason, string> = {
  auto: 'border-teal-200 bg-teal-50 text-teal-800',
  manual: 'border-slate-200 bg-slate-100 text-slate-700',
  'pre-restore': 'border-amber-200 bg-amber-50 text-amber-800',
  'pre-import': 'border-indigo-200 bg-indigo-50 text-indigo-800',
};

type SettingsTab = 'security' | 'ai' | 'backups' | 'sample';

interface SettingsModalProps {
  open: boolean;
  storageMode: StorageMode;
  cloudAvailable: boolean;
  cloudUser: CloudUser | null;
  pendingSyncCount?: number;
  syncing?: boolean;
  snapshot: StoreSnapshot;
  hasSampleData: boolean;
  backupVersion: number;
  onClose: () => void;
  onSyncNow?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchToCloudAuth: () => void;
  onPinUpdated: () => void;
  onLoadSampleData: () => Promise<void>;
  onClearSampleData: () => Promise<void>;
  onImportBundle: (rawJson: string, replaceExisting: boolean) => Promise<void>;
  onCreateBackup: () => Promise<BackupSummary>;
  onRestoreBackup: (id: string) => Promise<void>;
}

export function SettingsModal({
  open,
  storageMode,
  cloudAvailable,
  cloudUser,
  pendingSyncCount = 0,
  syncing = false,
  snapshot,
  hasSampleData,
  backupVersion,
  onClose,
  onSyncNow,
  onSignOut,
  onSwitchToCloudAuth,
  onPinUpdated,
  onLoadSampleData,
  onClearSampleData,
  onImportBundle,
  onCreateBackup,
  onRestoreBackup,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('security');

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

  // Gemini key state
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiMsg, setGeminiMsg] = useState('');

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
    setGeminiKey(getRawLocalGeminiKey());
    setGeminiMsg('');
    setDataMsg(null);
    setBackupMsg(null);
    setRestoreCandidateId(null);
  }, [open]);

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
        text: `پشتیبان دستی ثبت شد: ${formatNumber(result.factorCount)} فاکتور، ${formatNumber(result.paymentCount)} پرداخت و ${formatNumber(result.receiptCount)} رسید (${formatBytes(result.sizeBytes)}).`,
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ثبت پشتیبان ناموفق بود.',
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
      setBackupMsg({ kind: 'ok', text: 'فایل JSON پشتیبان دانلود شد.' });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'دانلود پشتیبان ناموفق بود.',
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
        text: 'داده‌ها از پشتیبان انتخاب‌شده بازیابی شد. وضعیت قبلی هم به‌عنوان پشتیبان «پیش از بازیابی» ذخیره شد.',
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'بازیابی پشتیبان ناموفق بود.',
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
      setAccountPwdMsg({ kind: 'err', text: 'رمز عبور فعلی را وارد کنید.' });
      return;
    }
    if (newAccountPwd.length < 6) {
      setAccountPwdMsg({ kind: 'err', text: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    if (newAccountPwd !== confAccountPwd) {
      setAccountPwdMsg({ kind: 'err', text: 'رمز جدید و تکرار آن یکسان نیستند.' });
      return;
    }
    setAccountBusy(true);
    try {
      await changeAccountPassword(curAccountPwd, newAccountPwd);
      setCurAccountPwd('');
      setNewAccountPwd('');
      setConfAccountPwd('');
      setAccountPwdMsg({ kind: 'ok', text: 'رمز عبور حساب با موفقیت تغییر یافت.' });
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
      setPinMsg({ kind: 'err', text: 'رمز توسط VITE_APP_PIN در فایل .env قفل شده است.' });
      return;
    }
    if (!isValidPin(newPin)) {
      setPinMsg({ kind: 'err', text: 'پین جدید باید ۴ تا ۶ رقمی باشد.' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMsg({ kind: 'err', text: 'پین جدید و تأیید آن یکسان نیستند.' });
      return;
    }
    if (pinExists) {
      const ok = await verifyPin(currentPin);
      if (!ok) {
        setPinMsg({ kind: 'err', text: 'پین فعلی نادرست است.' });
        return;
      }
    }
    await savePin(newPin);
    setPinExists(true);
    onPinUpdated();
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMsg({ kind: 'ok', text: 'قفل پین روی این دستگاه ذخیره شد.' });
  };

  const handleRemovePin = () => {
    clearStoredPin();
    setPinExists(false);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    onPinUpdated();
    setPinMsg({ kind: 'ok', text: 'قفل پین از این دستگاه برداشته شد.' });
  };

  const handleSaveGeminiKey = (e: FormEvent) => {
    e.preventDefault();
    saveGeminiKey(geminiKey);
    setGeminiMsg(
      geminiKey.trim()
        ? 'کلید API جمنای روی این دستگاه ذخیره شد.'
        : 'کلید ذخیره‌شده از این دستگاه پاک شد.'
    );
  };

  const handleExportJson = async () => {
    setBusy(true);
    setDataMsg(null);
    try {
      await exportJsonBackup(snapshot, includeReceiptsInExport);
      setDataMsg({ kind: 'ok', text: 'پشتیبان JSON دانلود شد.' });
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'خروجی گرفتن ناموفق بود.',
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
        text: `${formatNumber(bundle.companies.length)} شرکت، ${formatNumber(bundle.factors.length)} فاکتور و ${formatNumber(bundle.payments.length)} پرداخت وارد شد.`,
      });
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ورود اطلاعات ناموفق بود.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = (scope: DepartmentId | 'all') => {
    exportCsv(snapshot, scope);
    setDataMsg({ kind: 'ok', text: 'فایل CSV دانلود شد.' });
  };

  const handleToggleSample = async () => {
    setBusy(true);
    setDataMsg(null);
    try {
      if (hasSampleData) {
        await onClearSampleData();
        setDataMsg({ kind: 'ok', text: 'داده‌های نمونه حذف شد.' });
      } else {
        await onLoadSampleData();
        setDataMsg({ kind: 'ok', text: 'داده‌های نمونه داروخانه برای هر دو بخش بارگذاری شد.' });
      }
    } catch (err) {
      setDataMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'عملیات ناموفق بود.',
      });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof KeyRound }> = [
    { id: 'security', label: 'حساب و امنیت', icon: KeyRound },
    { id: 'ai', label: 'هوش مصنوعی', icon: Sparkles },
    { id: 'backups', label: 'پشتیبان و خروجی', icon: Database },
    { id: 'sample', label: 'داده‌های نمونه', icon: ShieldCheck },
  ];

  return (
    <ModalShell
      open={open}
      titleId="settings-modal-title"
      title="تنظیمات و پشتیبان‌گیری"
      subtitle="مدیریت حساب کاربری، قفل پین، کلید Gemini، پشتیبان‌ها و خروجی اکسل."
      maxWidthClass="max-w-2xl"
      busy={busy || backupWorking || accountBusy}
      onClose={onClose}
      icon={
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
          <Settings className="h-4 w-4" />
        </div>
      }
    >
      {/* Tab Bar */}
      <div className="border-b border-slate-200 bg-white px-4 pt-3 sm:px-5">
        <div
          role="tablist"
          aria-label="بخش‌های تنظیمات"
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
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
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
              <section className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
                      <Cloud className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 text-xs leading-6">
                      <div className="font-bold text-slate-900">
                        {cloudUser.displayName || 'حساب همگام‌سازی ابری'}
                      </div>
                      <div className="truncate text-slate-600" dir="ltr">
                        {cloudUser.email}
                      </div>
                      <p className="mt-0.5 text-teal-800">
                        {pendingSyncCount > 0
                          ? `${formatNumber(pendingSyncCount)} تغییر آفلاین در انتظار همگام‌سازی است.`
                          : 'همگام‌سازی خصوصی بین گوشی و لپ‌تاپ فعال است (آفلاین و آنلاین).'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onSyncNow && (
                      <button
                        type="button"
                        disabled={syncing || accountBusy}
                        onClick={() => void onSyncNow()}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        <span>{syncing ? 'در حال همگام‌سازی...' : 'همگام‌سازی الان'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={accountBusy}
                      onClick={() => void onSignOut()}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>خروج از حساب</span>
                    </button>
                  </div>
                </div>

                {/* Change Account Password */}
                <form
                  onSubmit={(e) => void handleAccountPasswordChange(e)}
                  className="mt-4 space-y-3 border-t border-teal-200/80 pt-3.5"
                >
                  <div className="text-xs font-bold text-slate-800">تغییر رمز عبور حساب</div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="set-acc-cur"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        رمز فعلی
                      </label>
                      <input
                        id="set-acc-cur"
                        type="password"
                        dir="ltr"
                        value={curAccountPwd}
                        onChange={(e) => setCurAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-acc-new"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        رمز جدید (حداقل ۶ کاراکتر)
                      </label>
                      <input
                        id="set-acc-new"
                        type="password"
                        dir="ltr"
                        value={newAccountPwd}
                        onChange={(e) => setNewAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-acc-conf"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        تکرار رمز جدید
                      </label>
                      <input
                        id="set-acc-conf"
                        type="password"
                        dir="ltr"
                        value={confAccountPwd}
                        onChange={(e) => setConfAccountPwd(e.target.value)}
                        placeholder="••••••"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-end text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="status" aria-live="polite" className="text-xs font-medium">
                      {accountPwdMsg && (
                        <span
                          className={
                            accountPwdMsg.kind === 'ok' ? 'text-emerald-700' : 'text-red-700'
                          }
                        >
                          {accountPwdMsg.text}
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={accountBusy}
                      className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      {accountBusy ? 'در حال ذخیره...' : 'تغییر رمز عبور'}
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
                  <div className="text-xs leading-6 text-slate-600">
                    <div className="font-bold text-slate-900">حالت محلی فعال است (IndexedDB)</div>
                    <p className="mt-0.5">
                      داده‌ها بدون نیاز به اینترنت فقط در مرورگر همین دستگاه ذخیره می‌شوند.
                    </p>
                  </div>
                </div>
                {cloudAvailable && (
                  <button
                    type="button"
                    onClick={onSwitchToCloudAuth}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    <span>ورود یا ساخت حساب ابری</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick Device PIN Section */}
            <section className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-slate-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {cloudUser ? 'قفل پین سریع این دستگاه (اختیاری)' : 'تغییر رمز پین'}
                  </h3>
                </div>
                {cloudUser && pinExists && !envPin && (
                  <button
                    type="button"
                    onClick={handleRemovePin}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    حذف قفل پین
                  </button>
                )}
              </div>
              {cloudUser && !pinExists && !envPin && (
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  می‌توانید برای قفل کردن سریع صفحه روی این دستگاه یک پین ۴ تا ۶ رقمی بگذارید تا
                  همکاران بدون خروج از حساب نتوانند فاکتورها را ببینند.
                </p>
              )}
              {envPin ? (
                <p className="mt-2 text-xs leading-6 text-slate-600">
                  رمز پین از طریق{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5">VITE_APP_PIN</code> در تنظیمات
                  محیط اجرا قفل شده است.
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
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          پین فعلی
                        </label>
                        <input
                          id="set-cur-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={currentPin}
                          onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                          placeholder="••••"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                        />
                      </div>
                    )}
                    <div>
                      <label
                        htmlFor="set-new-pin"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        {pinExists ? 'پین جدید (۴ تا ۶ رقم)' : 'پین ۴ تا ۶ رقمی'}
                      </label>
                      <input
                        id="set-new-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="set-conf-pin"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        تأیید پین
                      </label>
                      <input
                        id="set-conf-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div role="status" aria-live="polite" className="text-xs font-medium">
                      {pinMsg && (
                        <span className={pinMsg.kind === 'ok' ? 'text-emerald-700' : 'text-red-700'}>
                          {pinMsg.text}
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      {pinExists ? 'به‌روزرسانی پین' : 'فعال‌سازی قفل پین'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </>
        )}

        {activeTab === 'ai' && (
          <section className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">
                تحلیل هوشمند عکس و متن فاکتور (Gemini API)
              </h3>
            </div>
            <p className="mt-1.5 text-xs leading-6 text-slate-600">
              از مدل <code className="rounded bg-slate-100 px-1.5 py-0.5">{GEMINI_MODEL}</code> برای
              خواندن عکس فاکتور و تحلیل متن‌های شلوغ (تشخیص بخش، شرکت/شخص، تاریخ، مبلغ و محصولات)
              استفاده می‌کند. کلید فقط در مرورگر همین دستگاه ذخیره می‌شود. دریافت کلید رایگان از{' '}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-teal-700 underline hover:text-teal-800"
              >
                Google AI Studio
              </a>
              .
            </p>
            {envGemini && (
              <p className="mt-2 rounded-lg bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800">
                یک کلید محیطی (<code className="font-mono">VITE_GEMINI_API_KEY</code>) فعال است.
                وارد کردن کلید در زیر، آن را روی این دستگاه جایگزین می‌کند.
              </p>
            )}
            <form onSubmit={handleSaveGeminiKey} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label htmlFor="settings-gemini-key" className="sr-only">
                کلید API جمنای
              </label>
              <input
                id="settings-gemini-key"
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="کلید API جمنای خود را بچسبانید (AIza...)"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none"
                autoComplete="off"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                ذخیره کلید
              </button>
            </form>
            {geminiMsg && (
              <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
                {geminiMsg}
              </p>
            )}
          </section>
        )}

        {activeTab === 'backups' && (
          <>
            {/* Local Self-Backup Section */}
            <section className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      پشتیبان‌های خودکار درون مرورگر
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    تا {formatNumber(MAX_AUTO_BACKUPS)} پشتیبان خودکار و{' '}
                    {formatNumber(MAX_PROTECTED_BACKUPS)} پشتیبان دستی/ایمنی به‌صورت خودکار نگهداری
                    می‌شوند.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={backupWorking || busy}
                  onClick={() => void handleManualBackup()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {creatingBackup ? 'در حال ثبت...' : 'ثبت پشتیبان دستی'}
                </button>
              </div>

              <div className="mt-3">
                {backupsLoading && backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                    در حال خواندن پشتیبان‌ها...
                  </div>
                ) : backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs leading-5 text-slate-600">
                    هنوز پشتیبانی ثبت نشده است. با ثبت اولین شرکت یا فاکتور، پشتیبان خودکار ساخته
                    می‌شود.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {backups.map((backup) => {
                      const isBusy = backupBusyId === backup.id;
                      const confirming = restoreCandidateId === backup.id;
                      return (
                        <li
                          key={backup.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${BACKUP_REASON_STYLES[backup.reason]}`}
                                >
                                  {BACKUP_REASON_LABELS[backup.reason]}
                                </span>
                                <span className="text-xs font-semibold text-slate-800 tabular-nums">
                                  {formatDateTimeShort(backup.createdAt)}
                                </span>
                              </div>
                              <div className="mt-1 text-xs leading-5 text-slate-600">
                                {formatNumber(backup.companyCount)} شرکت ·{' '}
                                {formatNumber(backup.factorCount)} فاکتور ·{' '}
                                {formatNumber(backup.paymentCount)} پرداخت ·{' '}
                                {formatNumber(backup.receiptCount)} رسید ·{' '}
                                {formatBytes(backup.sizeBytes)}
                              </div>
                            </div>

                            {!confirming && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={backupWorking || busy}
                                  onClick={() => void handleDownloadStoredBackup(backup)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  دانلود
                                </button>
                                <button
                                  type="button"
                                  disabled={backupWorking || busy}
                                  onClick={() => setRestoreCandidateId(backup.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  بازیابی
                                </button>
                              </div>
                            )}
                          </div>

                          {confirming && (
                            <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                              <p>
                                همه داده‌های فعلی با این نسخه ({formatNumber(backup.factorCount)} فاکتور)
                                جایگزین می‌شوند. پیش از آن یک پشتیبان «پیش از بازیابی» گرفته می‌شود.
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmRestore(backup)}
                                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                  {isBusy ? 'در حال بازیابی...' : 'بله، بازیابی کن'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setRestoreCandidateId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  انصراف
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
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-red-200 bg-red-50 text-red-700'
                    }`}
                  >
                    {backupMsg.text}
                  </div>
                )}
              </div>
            </section>

            {/* File Export / Import & CSV */}
            <section className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-900">خروجی فایل و اکسل (JSON / CSV)</h3>
              </div>

              <div className="mt-3 space-y-3">
                <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={includeReceiptsInExport}
                        onChange={(e) => setIncludeReceiptsInExport(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700"
                      />
                      شامل کردن عکس‌های رسید در پشتیبان JSON
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleExportJson()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      خروجی پشتیبان (JSON)
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={replaceOnImport}
                        onChange={(e) => setReplaceOnImport(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-red-600"
                      />
                      جایگزینی کامل داده‌های فعلی هنگام ورود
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      ورود پشتیبان (JSON)
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    خروجی CSV (Excel / Google Sheets)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportCsv('medicine')}
                      className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                      CSV بخش دارو
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('cosmetics')}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      CSV بخش آرایشی و بهداشتی
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('all')}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      CSV کل فروشگاه
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'sample' && (
          <section className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">داده‌های نمونه داروخانه</h3>
              <p className="mt-1 text-xs leading-6 text-slate-600">
                {hasSampleData
                  ? 'تأمین‌کنندگان و فاکتورهای نمایشی هم‌اکنون بارگذاری شده‌اند. هر زمان بخواهید می‌توانید بدون تأثیر روی اطلاعات واقعی آن‌ها را حذف کنید.'
                  : 'تأمین‌کنندگان، فاکتورها و تسویه‌های نمونه واقعی بخش دارو و آرایشی را بارگذاری کنید تا FactorFlow را آزمایش کنید.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleSample()}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 ${
                hasSampleData
                  ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                  : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
              }`}
            >
              {hasSampleData ? (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  پاک کردن داده‌های نمونه
                </>
              ) : (
                <>
                  <Database className="h-3.5 w-3.5" />
                  بارگذاری داده‌های نمونه
                </>
              )}
            </button>
          </section>
        )}

        {dataMsg && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              dataMsg.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {dataMsg.text}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
