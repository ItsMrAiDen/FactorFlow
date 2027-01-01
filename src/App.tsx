import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  AppView,
  BackupSummary,
  Company,
  CompanyComputed,
  CompanyRole,
  DepartmentId,
  Factor,
  FactorComputed,
  FactorDirection,
  Payment,
  PaymentMethod,
  QuickImportDraft,
  QuickImportMode,
  QuickImportResult,
  ReceiptImage,
  StoreSnapshot,
} from './types';
import {
  getLocalOnlyOverride,
  hasStoredPin,
  isSessionUnlocked,
  setLocalOnlyOverride,
  setSessionUnlocked,
} from './lib/auth';
import {
  checkServerCapabilities,
  fetchSessionUser,
  getCachedCloudCapable,
  getCachedCloudUser,
  setCachedCloudUser,
  signOutAccount,
  type CloudUser,
} from './lib/cloudAuth';
import {
  CloudUnauthorizedError,
  cloudStore,
  getPendingSyncCount,
} from './lib/cloudStore';
import { formatNumber, generateId, roundCurrency } from './lib/format';
import { cleanCompanyName, findMatchingCompany, inferCompanyRole } from './lib/aiImport';
import { computeCompanies, computeDepartmentSummary, computeFactors } from './lib/compute';
import {
  exportJsonBackup,
  parseImportBundle,
  setStorageMode,
  storage,
} from './lib/storage';
import { createBackup, getBackupBundle, listBackups } from './lib/backups';
import { defaultAnalyticsUiState, type AnalyticsUiState } from './lib/analytics';
import {
  defaultFactorFilterState,
  toggleBalanceFilter,
  toggleCompanyFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from './lib/factorFilters';
import { CompanyColorProvider } from './lib/companyColors';
import { buildSampleData } from './lib/sampleData';
import { tr as tStatic, useLang } from './lib/i18n';
import {
  getMaxSerialNumber,
  getNextPaymentSerialNumber,
  getNextSerialNumber,
  normalizeFactorSerials,
  normalizePaymentSerials,
  withFactorSerials,
} from './lib/serials';
import { AuthScreen } from './components/AuthScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { Header } from './components/Header';
import { DepartmentSelector } from './components/DepartmentSelector';
import { CompanyDirectory } from './components/CompanyDirectory';
import { CompanyDetail, type CompanyFocusTarget } from './components/CompanyDetail';
import { CompanyModal } from './components/CompanyModal';
import { FactorDetailModal } from './components/FactorDetailModal';
import { FactorModal } from './components/FactorModal';
import { QuickImportModal } from './components/QuickImportModal';
import { ReceiptPreviewModal } from './components/ReceiptPreviewModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { StatsDashboard } from './components/StatsDashboard';
import { SettlementsDirectory } from './components/SettlementsDirectory';
import { AddSettlementModal } from './components/AddSettlementModal';

type ConfirmState =
  | { kind: 'delete_company'; company: CompanyComputed }
  | { kind: 'delete_factor'; factor: FactorComputed }
  | { kind: 'delete_payment'; payment: Payment }
  | { kind: 'reset_store' }
  | null;

const EMPTY_SNAPSHOT: StoreSnapshot = { companies: [], factors: [], payments: [] };

export default function App() {
  const { tr } = useLang();
  const [unlocked, setUnlocked] = useState<boolean>(() => isSessionUnlocked());
  const [view, setView] = useState<AppView>({ kind: 'departments' });
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);
  const [statsUiState, setStatsUiState] = useState<AnalyticsUiState>(() => defaultAnalyticsUiState());
  const [statsFactorFilters, setStatsFactorFilters] = useState<FactorFilterState>(() =>
    defaultFactorFilterState()
  );
  const [directoryTabByDept, setDirectoryTabByDept] = useState<
    Record<DepartmentId, 'companies' | 'factors'>
  >({
    medicine: 'companies',
    cosmetics: 'companies',
  });
  const [directoryFiltersByDept, setDirectoryFiltersByDept] = useState<
    Record<DepartmentId, FactorFilterState>
  >({
    medicine: defaultFactorFilterState(),
    cosmetics: defaultFactorFilterState(),
  });
  const [companyFiltersById, setCompanyFiltersById] = useState<Record<string, FactorFilterState>>(
    {}
  );
  const [snapshot, setSnapshot] = useState<StoreSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [backupVersion, setBackupVersion] = useState(0);

  // Modals state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [companyModal, setCompanyModal] = useState<{
    open: boolean;
    department: DepartmentId;
    editing: Company | null;
  }>({ open: false, department: 'medicine', editing: null });

  const [factorModal, setFactorModal] = useState<{
    open: boolean;
    editing: Factor | null;
    autoScan: boolean;
    autoText: boolean;
  }>({ open: false, editing: null, autoScan: false, autoText: false });

  const [quickImport, setQuickImport] = useState<{
    open: boolean;
    mode: QuickImportMode;
    department: DepartmentId;
  }>({ open: false, mode: 'text', department: 'medicine' });

  const [previewFactor, setPreviewFactor] = useState<FactorComputed | null>(null);
  const [settlementModal, setSettlementModal] = useState<{
    open: boolean;
    editing: Payment | null;
    initialDepartment: DepartmentId | 'all';
  }>({ open: false, editing: null, initialDepartment: 'all' });
  const [detailModal, setDetailModal] = useState<{
    factorId: string;
    paymentId?: string;
  } | null>(null);
  const [focusTarget, setFocusTarget] = useState<CompanyFocusTarget | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Cloud / Local mode & auth state
  const [cloudAvailable, setCloudAvailable] = useState<boolean>(() => getCachedCloudCapable());
  const [emailResetEnabled, setEmailResetEnabled] = useState(false);
  const [localOnlyOverride, setLocalOnlyOverrideState] = useState<boolean>(() =>
    getLocalOnlyOverride()
  );
  const [authReady, setAuthReady] = useState<boolean>(() => getLocalOnlyOverride());
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(() => getCachedCloudUser());
  const [resetToken, setResetToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('reset_token');
    } catch {
      return null;
    }
  });
  const [pinConfigVersion, setPinConfigVersion] = useState(0);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const storageMode = cloudAvailable && !localOnlyOverride ? 'cloud' : 'local';
  setStorageMode(storageMode, cloudUser?.uid ?? null);

  const deviceHasPin = useMemo(() => {
    void pinConfigVersion;
    return hasStoredPin();
  }, [pinConfigVersion]);

  const pinRequired = storageMode === 'local' ? true : deviceHasPin;
  const backupOwnerId = storageMode === 'cloud' && cloudUser ? cloudUser.uid : 'local';

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const clearResetToken = useCallback(() => {
    setResetToken(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('reset_token')) {
        url.searchParams.delete('reset_token');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }, []);

  // Detect whether this deployment has PostgreSQL cloud sync enabled & verify session
  useEffect(() => {
    let active = true;

    const bootstrapAuth = async () => {
      const caps = await checkServerCapabilities();
      if (!active) return;
      setCloudAvailable(caps.cloudEnabled);
      setEmailResetEnabled(caps.emailResetEnabled);

      if (!caps.cloudEnabled || localOnlyOverride) {
        setAuthReady(true);
        if (!caps.cloudEnabled) {
          setCloudUser(null);
        }
        return;
      }

      const { user } = await fetchSessionUser();
      if (!active) return;
      setCloudUser(user);
      setAuthReady(true);
    };

    void bootstrapAuth();
    return () => {
      active = false;
    };
  }, [localOnlyOverride]);

  const refreshPendingCount = useCallback(async (uid: string | null) => {
    if (!uid) {
      setPendingSyncCount(0);
      return;
    }
    try {
      setPendingSyncCount(await getPendingSyncCount(uid));
    } catch {
      // ignore
    }
  }, []);

  const handleUnauthorized = useCallback(() => {
    setCachedCloudUser(null);
    setCloudUser(null);
    setSnapshot(EMPTY_SNAPSHOT);
    setSettingsOpen(false);
    setSessionUnlocked(false);
    setUnlocked(false);
    showToast(
      tStatic(
        'نشست کاربری شما منقضی شد. لطفاً دوباره وارد شوید.',
        'Your session expired. Please sign in again.'
      ),
      'err'
    );
  }, [showToast]);

  const readyForData =
    storageMode === 'local'
      ? unlocked
      : authReady && cloudUser !== null && (!pinRequired || unlocked);

  // Sync function for Cloud Mode
  const syncCloudData = useCallback(
    async (uid: string, showFeedback = false) => {
      setSyncing(true);
      try {
        const { snapshot: syncedSnap, synced } = await cloudStore.syncWithServer(uid);
        setSnapshot(withFactorSerials(syncedSnap));
        await refreshPendingCount(uid);
        if (showFeedback) {
          showToast(
            synced
              ? tStatic('داده‌ها با سرور همگام‌سازی شد.', 'Synced with cloud server.')
              : tStatic(
                  'اتصال به سرور برقرار نیست؛ تغییرات در صف همگام‌سازی باقی ماندند.',
                  'Server unreachable — offline changes remain queued safely.'
                ),
            synced ? 'ok' : 'err'
          );
        }
      } catch (err) {
        if (err instanceof CloudUnauthorizedError) {
          handleUnauthorized();
        } else if (showFeedback) {
          showToast(
            err instanceof Error ? err.message : tStatic('همگام‌سازی ناموفق بود.', 'Sync failed.'),
            'err'
          );
        }
      } finally {
        setSyncing(false);
      }
    },
    [handleUnauthorized, refreshPendingCount, showToast]
  );

  // Initial load once authenticated & unlocked
  useEffect(() => {
    if (!readyForData) return;
    let active = true;
    setLoading(true);
    setLoadError('');

    const init = async () => {
      try {
        if (storageMode === 'cloud' && cloudUser) {
          // 1) Instant render from IndexedDB cache
          const cached = await cloudStore.loadFromCacheFirst(cloudUser.uid);
          if (!active) return;
          setSnapshot(withFactorSerials(cached));
          await refreshPendingCount(cloudUser.uid);
          setLoading(false);

          // 2) Background sync with PostgreSQL server
          await syncCloudData(cloudUser.uid, false);
        } else {
          const data = await storage.loadAll();
          if (!active) return;
          setSnapshot(data);
          setPendingSyncCount(0);
          setLoading(false);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof CloudUnauthorizedError) {
          handleUnauthorized();
          setLoading(false);
        } else {
          setLoadError(
            err instanceof Error
              ? err.message
              : tStatic('بارگذاری داده‌های فروشگاه ناموفق بود.', 'Failed to load store data.')
          );
          setLoading(false);
        }
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [readyForData, storageMode, cloudUser, handleUnauthorized, refreshPendingCount, syncCloudData]);

  // Automatic background sync when returning online, switching back to tab, or every 30s
  useEffect(() => {
    if (!readyForData || storageMode !== 'cloud' || !cloudUser) return;
    const uid = cloudUser.uid;

    const trigger = () => {
      if (document.visibilityState === 'visible') {
        void syncCloudData(uid, false);
      }
    };

    window.addEventListener('online', trigger);
    document.addEventListener('visibilitychange', trigger);
    const interval = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        void syncCloudData(uid, false);
      }
    }, 30000);

    return () => {
      window.removeEventListener('online', trigger);
      document.removeEventListener('visibilitychange', trigger);
      window.clearInterval(interval);
    };
  }, [readyForData, storageMode, cloudUser, syncCloudData]);

  // Automatic local self-backup scoped to active owner
  const autoBackupReady = readyForData && !loading && !loadError;
  useEffect(() => {
    if (!autoBackupReady) return;
    const isEmpty =
      snapshot.companies.length === 0 &&
      snapshot.factors.length === 0 &&
      snapshot.payments.length === 0;
    if (isEmpty) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const latestBefore = (await listBackups(backupOwnerId))[0];
          const result = await createBackup(snapshot, 'auto', {
            ownerId: backupOwnerId,
            getReceipts: () => storage.getAllReceipts(),
          });
          if (cancelled) return;
          if (!latestBefore || latestBefore.id !== result.id) {
            setBackupVersion((v) => v + 1);
          }
        } catch (err) {
          console.warn('Auto backup failed:', err);
        }
      })();
    }, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [autoBackupReady, snapshot, backupOwnerId]);

  const handleCreateBackup = async (): Promise<BackupSummary> => {
    const result = await createBackup(snapshot, 'manual', {
      ownerId: backupOwnerId,
      force: true,
      getReceipts: () => storage.getAllReceipts(),
    });
    setBackupVersion((v) => v + 1);
    return result;
  };

  const handleDownloadBackupFile = async (): Promise<void> => {
    await exportJsonBackup(snapshot, true);
  };

  const handleRestoreBackup = async (id: string): Promise<void> => {
    const bundle = await getBackupBundle(id);
    if (!bundle) throw new Error(tr('پشتیبان موردنظر پیدا نشد.', 'Backup snapshot not found.'));
    try {
      await createBackup(snapshot, 'pre-restore', {
        ownerId: backupOwnerId,
        force: true,
        getReceipts: () => storage.getAllReceipts(),
      });
    } catch (err) {
      console.warn('Pre-restore backup failed:', err);
    }
    const restored: StoreSnapshot = {
      companies: bundle.companies,
      factors: normalizeFactorSerials(bundle.factors).factors,
      payments: bundle.payments,
    };
    await storage.replaceAll(restored, bundle.receipts);
    setSnapshot(restored);
    if (storageMode === 'cloud' && cloudUser) {
      await refreshPendingCount(cloudUser.uid);
    }
    setBackupVersion((v) => v + 1);
    showToast(tr('داده‌ها با موفقیت از پشتیبان بازیابی شد.', 'Data restored from backup.'));
  };

  const handleUnlock = useCallback(() => {
    setSessionUnlocked(true);
    setUnlocked(true);
  }, []);

  const handleLock = useCallback(() => {
    setSessionUnlocked(false);
    setUnlocked(false);
    setSettingsOpen(false);
    setCompanyModal({ open: false, department: 'medicine', editing: null });
    setFactorModal({ open: false, editing: null, autoScan: false, autoText: false });
    setQuickImport((prev) => ({ ...prev, open: false }));
    setPreviewFactor(null);
    setConfirmState(null);
  }, []);

  const handleUseLocalMode = useCallback(() => {
    setLocalOnlyOverride(true);
    setLocalOnlyOverrideState(true);
    setStorageMode('local', null);
    setSnapshot(EMPTY_SNAPSHOT);
    setPendingSyncCount(0);
    setView({ kind: 'departments' });
    setLoadError('');
    setUnlocked(isSessionUnlocked());
  }, []);

  const handleSwitchToCloudAuth = useCallback(async () => {
    setSettingsOpen(false);
    setLocalOnlyOverride(false);
    setLocalOnlyOverrideState(false);
    setSnapshot(EMPTY_SNAPSHOT);
    setView({ kind: 'departments' });
    setLoadError('');
    setSessionUnlocked(false);
    setUnlocked(false);
    setAuthReady(false);
    const { user } = await fetchSessionUser();
    setCloudUser(user);
    setAuthReady(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    setSettingsOpen(false);
    setCompanyModal({ open: false, department: 'medicine', editing: null });
    setFactorModal({ open: false, editing: null, autoScan: false, autoText: false });
    setQuickImport((prev) => ({ ...prev, open: false }));
    setPreviewFactor(null);
    setConfirmState(null);
    await signOutAccount();
    setCloudUser(null);
    setSnapshot(EMPTY_SNAPSHOT);
    setPendingSyncCount(0);
    setView({ kind: 'departments' });
    setSessionUnlocked(false);
    setUnlocked(false);
  }, []);

  // Derived computations
  const computedFactors = useMemo(
    () => computeFactors(snapshot.factors, snapshot.payments),
    [snapshot.factors, snapshot.payments]
  );

  const medicineSummary = useMemo(
    () => computeDepartmentSummary(snapshot.companies, computedFactors, 'medicine'),
    [snapshot.companies, computedFactors]
  );

  const cosmeticsSummary = useMemo(
    () => computeDepartmentSummary(snapshot.companies, computedFactors, 'cosmetics'),
    [snapshot.companies, computedFactors]
  );

  const activeDepartment: DepartmentId | null =
    view.kind === 'departments' || view.kind === 'stats' || view.kind === 'settlements'
      ? null
      : view.department;

  const medicineCompanies = useMemo(
    () => computeCompanies(snapshot.companies, computedFactors, 'medicine'),
    [snapshot.companies, computedFactors]
  );

  const cosmeticsCompanies = useMemo(
    () => computeCompanies(snapshot.companies, computedFactors, 'cosmetics'),
    [snapshot.companies, computedFactors]
  );

  const activeCompanies =
    activeDepartment === 'medicine'
      ? medicineCompanies
      : activeDepartment === 'cosmetics'
        ? cosmeticsCompanies
        : [];

  const activeCompany: CompanyComputed | null =
    view.kind === 'company'
      ? activeCompanies.find((c) => c.id === view.companyId) ?? null
      : null;

  const factorModalCompany: Company | null = factorModal.editing
    ? snapshot.companies.find((c) => c.id === factorModal.editing?.companyId) ?? activeCompany
    : activeCompany;

  const activeCompanyFactors = useMemo(() => {
    if (!activeCompany) return [];
    return computedFactors.filter(
      (f) => f.companyId === activeCompany.id && f.department === activeCompany.department
    );
  }, [activeCompany, computedFactors]);

  const hasSampleData = useMemo(
    () =>
      snapshot.companies.some((c) => c.isSample) ||
      snapshot.factors.some((f) => f.isSample) ||
      snapshot.payments.some((p) => p.isSample),
    [snapshot]
  );

  const hasAnyData =
    snapshot.companies.length > 0 || snapshot.factors.length > 0 || snapshot.payments.length > 0;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [view]);

  useEffect(() => {
    if (view.kind === 'company' && !loading && !activeCompany) {
      setView({ kind: 'directory', department: view.department });
    }
  }, [view, loading, activeCompany]);

  const afterMutation = useCallback(async () => {
    if (storageMode === 'cloud' && cloudUser) {
      await refreshPendingCount(cloudUser.uid);
    }
  }, [storageMode, cloudUser, refreshPendingCount]);

  // CRUD handlers
  const handleSaveCompany = async (data: {
    name: string;
    role: CompanyRole;
    phone: string;
    notes: string;
  }) => {
    const now = new Date().toISOString();
    const editing = companyModal.editing;
    const company: Company = editing
      ? {
          ...editing,
          ...data,
          updatedAt: now,
        }
      : {
          id: generateId('co'),
          department: companyModal.department,
          ...data,
          createdAt: now,
          updatedAt: now,
        };

    try {
      await storage.saveCompany(company);
      setSnapshot((prev) => ({
        ...prev,
        companies: editing
          ? prev.companies.map((c) => (c.id === company.id ? company : c))
          : [...prev.companies, company],
      }));
      await afterMutation();
      showToast(
        editing
          ? tr('اطلاعات شرکت به‌روزرسانی شد.', 'Company updated.')
          : tr(`«${company.name}» اضافه شد.`, `Added "${company.name}".`)
      );
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleUpdateCompanyNotes = async (company: Company, notes: string) => {
    const updated: Company = {
      ...company,
      notes,
      updatedAt: new Date().toISOString(),
    };
    try {
      await storage.saveCompany(updated);
      setSnapshot((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => (c.id === updated.id ? updated : c)),
      }));
      await afterMutation();
      showToast(tr('یادداشت شرکت ذخیره شد.', 'Company note saved.'));
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleSaveFactor = async (
    data: {
      factorNumber: string;
      date: string;
      items: string;
      direction: FactorDirection;
      totalAmount: number;
      notes: string;
    },
    receipt: ReceiptImage | null,
    removeExistingReceipt: boolean
  ) => {
    const editing = factorModal.editing;
    const targetCompany = editing
      ? snapshot.companies.find((c) => c.id === editing.companyId) ?? activeCompany
      : activeCompany;
    if (!targetCompany) return;
    const now = new Date().toISOString();
    const factorId = editing?.id ?? generateId('fa');

    const finalReceipt = receipt ? { ...receipt, id: factorId } : null;
    const hasReceipt = finalReceipt
      ? true
      : removeExistingReceipt
        ? false
        : editing?.hasReceipt ?? false;
    const receiptSizeBytes = finalReceipt
      ? finalReceipt.sizeBytes
      : removeExistingReceipt
        ? undefined
        : editing?.receiptSizeBytes;

    const factor: Factor = editing
      ? {
          ...editing,
          ...data,
          serialNumber: editing.serialNumber,
          totalAmount: roundCurrency(data.totalAmount),
          hasReceipt,
          receiptSizeBytes,
          updatedAt: now,
        }
      : {
          id: factorId,
          department: targetCompany.department,
          companyId: targetCompany.id,
          serialNumber: getNextSerialNumber(snapshot.factors),
          ...data,
          totalAmount: roundCurrency(data.totalAmount),
          hasReceipt,
          receiptSizeBytes,
          createdAt: now,
          updatedAt: now,
        };

    try {
      await storage.saveFactor(factor, finalReceipt, removeExistingReceipt);
      setSnapshot((prev) => ({
        ...prev,
        factors: editing
          ? prev.factors.map((f) => (f.id === factor.id ? factor : f))
          : [...prev.factors, factor],
      }));
      await afterMutation();
      showToast(
        editing
          ? tr('فاکتور به‌روزرسانی شد.', 'Factor updated.')
          : tr(
              `فاکتور با شماره ترتیبی ${formatNumber(factor.serialNumber)} ذخیره شد.`,
              `Factor #${formatNumber(factor.serialNumber)} saved.`
            )
      );
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleUpdateFactorText = async (
    targetFactor: FactorComputed,
    patch: { items: string; notes: string }
  ) => {
    const existing = snapshot.factors.find((f) => f.id === targetFactor.id);
    if (!existing) return;
    const updated: Factor = {
      ...existing,
      items: patch.items,
      notes: patch.notes,
      updatedAt: new Date().toISOString(),
    };
    try {
      await storage.saveFactor(updated, null, false);
      setSnapshot((prev) => ({
        ...prev,
        factors: prev.factors.map((f) => (f.id === updated.id ? updated : f)),
      }));
      await afterMutation();
      showToast(tr('توضیحات و یادداشت فاکتور ذخیره شد.', 'Factor details updated.'));
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleQuickImportSave = async (
    draft: QuickImportDraft,
    receipt: ReceiptImage | null
  ): Promise<QuickImportResult> => {
    const now = new Date().toISOString();
    const cleanName = cleanCompanyName(draft.companyName);

    let company = findMatchingCompany(snapshot.companies, cleanName, draft.department);
    let createdCompany = false;
    if (!company) {
      company = {
        id: generateId('co'),
        department: draft.department,
        name: cleanName,
        role: inferCompanyRole(cleanName),
        phone: '',
        notes: '',
        createdAt: now,
        updatedAt: now,
      };
      createdCompany = true;
      await storage.saveCompany(company);
    }

    const factorId = generateId('fa');
    const finalReceipt = receipt ? { ...receipt, id: factorId, department: company.department } : null;
    const factor: Factor = {
      id: factorId,
      department: company.department,
      companyId: company.id,
      serialNumber: getNextSerialNumber(snapshot.factors),
      factorNumber: draft.factorNumber,
      date: draft.date,
      items: draft.items,
      direction: draft.direction,
      totalAmount: roundCurrency(draft.totalAmount),
      notes: draft.notes,
      hasReceipt: Boolean(finalReceipt),
      receiptSizeBytes: finalReceipt?.sizeBytes,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await storage.saveFactor(factor, finalReceipt);
    } catch (err) {
      if (createdCompany && company) {
        try {
          await storage.deleteCompanyCascade(company.id, [], []);
        } catch (cleanupErr) {
          console.warn('Cleanup of orphan company failed:', cleanupErr);
        }
      }
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      throw err;
    }

    setSnapshot((prev) => ({
      companies: createdCompany ? [...prev.companies, company] : prev.companies,
      factors: [...prev.factors, factor],
      payments: prev.payments,
    }));
    await afterMutation();

    showToast(
      tr(
        `فاکتور با شماره ترتیبی ${formatNumber(factor.serialNumber)} برای «${company.name}» ثبت شد.`,
        `Factor #${formatNumber(factor.serialNumber)} saved under "${company.name}".`
      )
    );

    return {
      companyId: company.id,
      companyName: company.name,
      department: company.department,
      serialNumber: factor.serialNumber,
      createdCompany,
    };
  };

  const handleSavePayment = async (
    factor: FactorComputed,
    data: {
      id?: string;
      datePaid: string;
      amount: number;
      method: PaymentMethod;
      reference: string;
      notes: string;
    }
  ) => {
    const now = new Date().toISOString();
    const existing = data.id ? snapshot.payments.find((p) => p.id === data.id) : undefined;
    const payment: Payment = existing
      ? {
          ...existing,
          datePaid: data.datePaid,
          amount: roundCurrency(data.amount),
          method: data.method,
          reference: data.reference,
          notes: data.notes,
          updatedAt: now,
        }
      : {
          id: generateId('pay'),
          department: factor.department,
          companyId: factor.companyId,
          factorId: factor.id,
          serialNumber: getNextPaymentSerialNumber(snapshot.payments),
          datePaid: data.datePaid,
          amount: roundCurrency(data.amount),
          method: data.method,
          reference: data.reference,
          notes: data.notes,
          createdAt: now,
          updatedAt: now,
        };

    try {
      await storage.savePayment(payment);
      setSnapshot((prev) => ({
        ...prev,
        payments: existing
          ? prev.payments.map((p) => (p.id === payment.id ? payment : p))
          : [...prev.payments, payment],
      }));
      await afterMutation();
      showToast(
        existing
          ? tr('پرداخت به‌روزرسانی شد.', 'Payment updated.')
          : tr('پرداخت ثبت شد.', 'Payment recorded.')
      );
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.kind === 'delete_company') {
        const companyId = confirmState.company.id;
        const factorIds = snapshot.factors
          .filter((f) => f.companyId === companyId)
          .map((f) => f.id);
        const factorIdSet = new Set(factorIds);
        const paymentIds = snapshot.payments
          .filter((p) => p.companyId === companyId || factorIdSet.has(p.factorId))
          .map((p) => p.id);
        const paymentIdSet = new Set(paymentIds);

        await storage.deleteCompanyCascade(companyId, factorIds, paymentIds);
        setSnapshot((prev) => ({
          companies: prev.companies.filter((c) => c.id !== companyId),
          factors: prev.factors.filter((f) => !factorIdSet.has(f.id)),
          payments: prev.payments.filter((p) => !paymentIdSet.has(p.id)),
        }));
        if (view.kind === 'company' && view.companyId === companyId) {
          setView({ kind: 'directory', department: view.department });
        }
        setViewHistory((prev) =>
          prev.filter((item) => item.kind !== 'company' || item.companyId !== companyId)
        );
        setDirectoryFiltersByDept((prev) => ({
          medicine:
            prev.medicine.companyId === companyId
              ? { ...prev.medicine, companyId: 'all' }
              : prev.medicine,
          cosmetics:
            prev.cosmetics.companyId === companyId
              ? { ...prev.cosmetics, companyId: 'all' }
              : prev.cosmetics,
        }));
        setStatsFactorFilters((prev) =>
          prev.companyId === companyId ? { ...prev, companyId: 'all' } : prev
        );
        setCompanyFiltersById((prev) => {
          if (!(companyId in prev)) return prev;
          const next = { ...prev };
          delete next[companyId];
          return next;
        });
        await afterMutation();
        showToast(tr(`«${confirmState.company.name}» حذف شد.`, `Deleted "${confirmState.company.name}".`));
      } else if (confirmState.kind === 'delete_factor') {
        const factorId = confirmState.factor.id;
        const paymentIds = snapshot.payments
          .filter((p) => p.factorId === factorId)
          .map((p) => p.id);
        const paymentIdSet = new Set(paymentIds);

        await storage.deleteFactorCascade(factorId, paymentIds);
        setSnapshot((prev) => ({
          ...prev,
          factors: prev.factors.filter((f) => f.id !== factorId),
          payments: prev.payments.filter((p) => !paymentIdSet.has(p.id)),
        }));
        await afterMutation();
        showToast(tr('فاکتور حذف شد.', 'Factor deleted.'));
      } else if (confirmState.kind === 'delete_payment') {
        const paymentId = confirmState.payment.id;
        await storage.deletePayment(paymentId);
        setSnapshot((prev) => ({
          ...prev,
          payments: prev.payments.filter((p) => p.id !== paymentId),
        }));
        await afterMutation();
        showToast(tr('پرداخت حذف شد.', 'Payment deleted.'));
      } else if (confirmState.kind === 'reset_store') {
        try {
          await createBackup(snapshot, 'pre-restore', {
            ownerId: backupOwnerId,
            force: true,
            getReceipts: () => storage.getAllReceipts(),
          });
        } catch (err) {
          console.warn('Pre-reset safety backup failed:', err);
        }
        await storage.replaceAll(EMPTY_SNAPSHOT, []);
        setSnapshot(EMPTY_SNAPSHOT);
        setDetailModal(null);
        setPreviewFactor(null);
        setFocusTarget(null);
        setStatsFactorFilters(defaultFactorFilterState());
        setDirectoryFiltersByDept({
          medicine: defaultFactorFilterState(),
          cosmetics: defaultFactorFilterState(),
        });
        setDirectoryTabByDept({ medicine: 'companies', cosmetics: 'companies' });
        setCompanyFiltersById({});
        setViewHistory([]);
        setView({ kind: 'departments' });
        await afterMutation();
        setBackupVersion((v) => v + 1);
        showToast(
          tr(
            'تمام داده‌ها پاک شد و برنامه به حالت خالی و پیش‌فرض برگشت.',
            'All data removed and app reset to clean default.'
          )
        );
      }
      setConfirmState(null);
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else showToast(err instanceof Error ? err.message : tr('حذف ناموفق بود.', 'Delete failed.'), 'err');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleLoadSampleData = async () => {
    const baseSample = buildSampleData();
    const offset = getMaxSerialNumber(snapshot.factors.filter((f) => !f.isSample));
    const payOffset = getMaxSerialNumber(snapshot.payments.filter((p) => !p.isSample));
    const normalizedSamplePayments = normalizePaymentSerials(
      baseSample.payments.map((p, idx) => ({
        ...p,
        serialNumber: payOffset + idx + 1,
      }))
    ).payments;
    const sample: StoreSnapshot = {
      ...baseSample,
      factors:
        offset > 0
          ? baseSample.factors.map((f) => ({
              ...f,
              serialNumber: f.serialNumber + offset,
            }))
          : baseSample.factors,
      payments: normalizedSamplePayments,
    };
    try {
      await storage.bulkPutSnapshot(sample);
      setSnapshot((prev) => {
        const cMap = new Map(prev.companies.map((c) => [c.id, c]));
        for (const c of sample.companies) cMap.set(c.id, c);
        const fMap = new Map(prev.factors.map((f) => [f.id, f]));
        for (const f of sample.factors) fMap.set(f.id, f);
        const pMap = new Map(prev.payments.map((p) => [p.id, p]));
        for (const p of sample.payments) pMap.set(p.id, p);
        return {
          companies: Array.from(cMap.values()),
          factors: Array.from(fMap.values()),
          payments: Array.from(pMap.values()),
        };
      });
      await afterMutation();
      showToast(tr('داده‌های نمونه داروخانه بارگذاری شد.', 'Sample drugstore data loaded.'));
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleClearSampleData = async () => {
    const cIds = snapshot.companies.filter((c) => c.isSample).map((c) => c.id);
    const fIds = snapshot.factors.filter((f) => f.isSample).map((f) => f.id);
    const pIds = snapshot.payments.filter((p) => p.isSample).map((p) => p.id);
    const cSet = new Set(cIds);
    const fSet = new Set(fIds);
    const pSet = new Set(pIds);

    try {
      await storage.deleteSampleData(cIds, fIds, pIds);
      setSnapshot((prev) => ({
        companies: prev.companies.filter((c) => !cSet.has(c.id)),
        factors: prev.factors.filter((f) => !fSet.has(f.id)),
        payments: prev.payments.filter((p) => !pSet.has(p.id)),
      }));
      await afterMutation();
      showToast(tr('داده‌های نمونه پاک شد.', 'Sample data cleared.'));
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  const handleImportBundle = async (rawJson: string, replaceExisting: boolean) => {
    const bundle = parseImportBundle(rawJson);
    try {
      await createBackup(snapshot, 'pre-import', {
        ownerId: backupOwnerId,
        force: true,
        getReceipts: () => storage.getAllReceipts(),
      });
    } catch (err) {
      console.warn('Pre-import backup failed:', err);
    }
    const snap: StoreSnapshot = {
      companies: bundle.companies,
      factors: bundle.factors,
      payments: bundle.payments,
    };
    try {
      if (replaceExisting) {
        await storage.replaceAll(snap, bundle.receipts);
        setSnapshot(snap);
      } else {
        await storage.bulkPutSnapshot(snap, bundle.receipts);
        setSnapshot((prev) => {
          const cMap = new Map(prev.companies.map((c) => [c.id, c]));
          for (const c of snap.companies) cMap.set(c.id, c);
          const fMap = new Map(prev.factors.map((f) => [f.id, f]));
          for (const f of snap.factors) fMap.set(f.id, f);
          const pMap = new Map(prev.payments.map((p) => [p.id, p]));
          for (const p of snap.payments) pMap.set(p.id, p);
          return {
            companies: Array.from(cMap.values()),
            factors: Array.from(fMap.values()),
            payments: Array.from(pMap.values()),
          };
        });
      }
      await afterMutation();
      setBackupVersion((v) => v + 1);
      showToast(tr('پشتیبان با موفقیت وارد شد.', 'Backup imported successfully.'));
    } catch (err) {
      if (err instanceof CloudUnauthorizedError) handleUnauthorized();
      else throw err;
    }
  };

  // Cloud Auth Gate
  if (storageMode === 'cloud') {
    if (!authReady) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
          <Loader2 className="h-6 w-6 animate-spin text-teal-700 dark:text-teal-400" />
          <p className="text-sm font-medium">
            {tr('در حال بررسی حساب کاربری...', 'Checking account session...')}
          </p>
        </main>
      );
    }
    if (!cloudUser || resetToken) {
      return (
        <AuthScreen
          emailResetEnabled={emailResetEnabled}
          initialResetToken={resetToken}
          onAuthenticated={(user) => {
            setCloudUser(user);
            clearResetToken();
          }}
          onUseLocalMode={handleUseLocalMode}
          onClearResetToken={clearResetToken}
        />
      );
    }
  }

  // Optional (Cloud) or Required (Local) PIN Privacy Gate
  if (pinRequired && !unlocked) {
    return (
      <PinLockScreen
        onUnlock={handleUnlock}
        accountLabel={storageMode === 'cloud' ? cloudUser?.email : undefined}
        onSignOut={storageMode === 'cloud' ? () => void handleSignOut() : undefined}
      />
    );
  }

  const isSameRoute = (a: AppView, b: AppView): boolean => {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'directory' && b.kind === 'directory') return a.department === b.department;
    if (a.kind === 'company' && b.kind === 'company') {
      return a.department === b.department && a.companyId === b.companyId;
    }
    if (a.kind === 'stats' && b.kind === 'stats') return a.scope === b.scope;
    return true;
  };

  const navigateTo = (nextView: AppView) => {
    if (isSameRoute(view, nextView)) {
      setView(nextView);
      return;
    }
    setViewHistory((prev) => [...prev, view]);
    setView(nextView);
  };

  const navigateBack = () => {
    setFocusTarget(null);
    if (viewHistory.length > 0) {
      const previous = viewHistory[viewHistory.length - 1];
      setViewHistory((prev) => prev.slice(0, -1));
      setView(previous);
      return;
    }
    if (view.kind === 'company') {
      setView({ kind: 'directory', department: view.department });
      return;
    }
    setView({ kind: 'departments' });
  };

  return (
    <CompanyColorProvider companies={snapshot.companies}>
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md dark:focus:bg-teal-600"
      >
        {tr('رفتن به محتوای اصلی', 'Skip to main content')}
      </a>
      <Header
        activeDepartment={activeDepartment}
        statsActive={view.kind === 'stats'}
        settlementsActive={view.kind === 'settlements'}
        storageMode={storageMode}
        accountLabel={cloudUser ? cloudUser.displayName || cloudUser.email : null}
        pendingSyncCount={pendingSyncCount}
        syncing={syncing}
        showLockButton={pinRequired}
        onGoHome={() => {
          setFocusTarget(null);
          setViewHistory([]);
          setView({ kind: 'departments' });
        }}
        onOpenStats={() => navigateTo({ kind: 'stats', scope: 'all' })}
        onOpenSettlements={() => navigateTo({ kind: 'settlements', department: 'all' })}
        onSwitchDepartment={(dept) => navigateTo({ kind: 'directory', department: dept })}
        onSyncNow={
          storageMode === 'cloud' && cloudUser
            ? () => void syncCloudData(cloudUser.uid, true)
            : undefined
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onLock={handleLock}
      />

      <main id="main-content" tabIndex={-1} className="pb-12 outline-none">
        {loading ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-slate-600 dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-teal-700 dark:text-teal-400" />
            <p className="text-sm font-medium">
              {tr('در حال بارگذاری FactorFlow...', 'Loading FactorFlow...')}
            </p>
          </div>
        ) : loadError ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-red-200 bg-white p-6 text-center dark:border-red-900/70 dark:bg-slate-900">
            <h1 className="text-base font-bold text-red-700 dark:text-red-400">
              {tr('بارگذاری داده‌ها ناموفق بود', 'Failed to load data')}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {tr('بارگذاری مجدد صفحه', 'Reload Page')}
            </button>
          </div>
        ) : view.kind === 'departments' ? (
          <DepartmentSelector
            medicineSummary={medicineSummary}
            cosmeticsSummary={cosmeticsSummary}
            hasAnyData={hasAnyData}
            hasSampleData={hasSampleData}
            onSelect={(department) => navigateTo({ kind: 'directory', department })}
            onOpenStats={() => navigateTo({ kind: 'stats', scope: 'all' })}
            onOpenSettlements={() => navigateTo({ kind: 'settlements', department: 'all' })}
            onLoadSampleData={() => void handleLoadSampleData()}
            onClearSampleData={handleClearSampleData}
            onRequestResetStore={() => setConfirmState({ kind: 'reset_store' })}
            onCreateBackup={handleCreateBackup}
            onDownloadBackup={handleDownloadBackupFile}
          />
        ) : view.kind === 'settlements' ? (
          <SettlementsDirectory
            companies={snapshot.companies}
            factors={computedFactors}
            payments={snapshot.payments}
            initialDepartment={view.department ?? 'all'}
            onBack={navigateBack}
            onAddSettlement={(dept) =>
              setSettlementModal({
                open: true,
                editing: null,
                initialDepartment: dept ?? 'all',
              })
            }
            onEditSettlement={(payment) =>
              setSettlementModal({
                open: true,
                editing: payment,
                initialDepartment: payment.department,
              })
            }
            onDeleteSettlement={(payment) => setConfirmState({ kind: 'delete_payment', payment })}
            onOpenFactor={(factorId, paymentId) => setDetailModal({ factorId, paymentId })}
            onOpenCompany={(department, companyId) => {
              setFocusTarget(null);
              navigateTo({ kind: 'company', department, companyId });
            }}
          />
        ) : view.kind === 'stats' ? (
          <StatsDashboard
            scope={view.scope}
            companies={snapshot.companies}
            factors={computedFactors}
            uiState={statsUiState}
            onUiStateChange={setStatsUiState}
            factorFilters={statsFactorFilters}
            onFactorFiltersChange={setStatsFactorFilters}
            onScopeChange={(scope) => {
              setView({ kind: 'stats', scope });
              setStatsFactorFilters((prev) => ({ ...prev, companyId: 'all' }));
            }}
            onBack={navigateBack}
            onSelectCompany={(department, companyId) => {
              setFocusTarget(null);
              navigateTo({ kind: 'company', department, companyId });
            }}
            onSelectFactor={(factorId, paymentId) => setDetailModal({ factorId, paymentId })}
            onEditFactor={(factorId) => {
              const match = computedFactors.find((f) => f.id === factorId);
              if (match) {
                setFactorModal({ open: true, editing: match, autoScan: false, autoText: false });
              }
            }}
            onLoadSampleData={() => void handleLoadSampleData()}
          />
        ) : view.kind === 'directory' ? (
          <CompanyDirectory
            department={view.department}
            summary={view.department === 'medicine' ? medicineSummary : cosmeticsSummary}
            companies={activeCompanies}
            factors={computedFactors.filter((f) => f.department === view.department)}
            activeTab={directoryTabByDept[view.department]}
            factorFilters={directoryFiltersByDept[view.department]}
            onTabChange={(nextTab) =>
              setDirectoryTabByDept((prev) => ({ ...prev, [view.department]: nextTab }))
            }
            onFactorFiltersChange={(nextFilters) =>
              setDirectoryFiltersByDept((prev) => ({ ...prev, [view.department]: nextFilters }))
            }
            onBack={navigateBack}
            onOpenStats={() => navigateTo({ kind: 'stats', scope: view.department })}
            onSelectCompany={(companyId) => {
              setFocusTarget(null);
              navigateTo({ kind: 'company', department: view.department, companyId });
            }}
            onAddCompany={() =>
              setCompanyModal({ open: true, department: view.department, editing: null })
            }
            onEditCompany={(company) =>
              setCompanyModal({ open: true, department: view.department, editing: company })
            }
            onDeleteCompany={(company) => setConfirmState({ kind: 'delete_company', company })}
            onOpenFactor={(factor) => setDetailModal({ factorId: factor.id })}
            onEditFactor={(factor) =>
              setFactorModal({ open: true, editing: factor, autoScan: false, autoText: false })
            }
            onDeleteFactor={(factor) => setConfirmState({ kind: 'delete_factor', factor })}
            onViewReceipt={(factor) => setPreviewFactor(factor)}
            onQuickImport={(mode) =>
              setQuickImport({ open: true, mode, department: view.department })
            }
          />
        ) : activeCompany ? (
          <CompanyDetail
            company={activeCompany}
            factors={activeCompanyFactors}
            focusTarget={focusTarget}
            factorFilters={companyFiltersById[activeCompany.id] ?? defaultFactorFilterState()}
            onFactorFiltersChange={(nextFilters) =>
              setCompanyFiltersById((prev) => ({ ...prev, [activeCompany.id]: nextFilters }))
            }
            onBack={navigateBack}
            onEditCompany={() =>
              setCompanyModal({
                open: true,
                department: activeCompany.department,
                editing: activeCompany,
              })
            }
            onSaveCompanyNotes={handleUpdateCompanyNotes}
            onAddFactor={(mode) =>
              setFactorModal({
                open: true,
                editing: null,
                autoScan: mode === 'scan',
                autoText: mode === 'text',
              })
            }
            onEditFactor={(factor) =>
              setFactorModal({ open: true, editing: factor, autoScan: false, autoText: false })
            }
            onSaveFactorText={handleUpdateFactorText}
            onDeleteFactor={(factor) => setConfirmState({ kind: 'delete_factor', factor })}
            onViewReceipt={(factor) => setPreviewFactor(factor)}
            onOpenFactorModal={(factor, paymentId) =>
              setDetailModal({ factorId: factor.id, paymentId })
            }
            onSavePayment={handleSavePayment}
            onDeletePayment={(payment) => setConfirmState({ kind: 'delete_payment', payment })}
          />
        ) : null}
      </main>

      {/* Modals */}
      <CompanyModal
        open={companyModal.open}
        department={companyModal.department}
        editingCompany={companyModal.editing}
        onClose={() => setCompanyModal((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveCompany}
      />

      <QuickImportModal
        open={quickImport.open}
        initialMode={quickImport.mode}
        initialDepartment={quickImport.department}
        companies={snapshot.companies}
        nextSerialNumber={getNextSerialNumber(snapshot.factors)}
        onClose={() => setQuickImport((prev) => ({ ...prev, open: false }))}
        onImport={handleQuickImportSave}
        onViewCompany={(department, companyId) => {
          setQuickImport((prev) => ({ ...prev, open: false }));
          setFocusTarget(null);
          navigateTo({ kind: 'company', department, companyId });
        }}
      />

      <FactorDetailModal
        factor={detailModal ? computedFactors.find((f) => f.id === detailModal.factorId) ?? null : null}
        company={
          detailModal
            ? (() => {
                const f = computedFactors.find((item) => item.id === detailModal.factorId);
                return f ? snapshot.companies.find((c) => c.id === f.companyId) ?? null : null;
              })()
            : null
        }
        highlightedPaymentId={detailModal?.paymentId}
        childModalOpen={factorModal.open || Boolean(previewFactor)}
        onClose={() => setDetailModal(null)}
        onEditFactor={(factor) =>
          setFactorModal({ open: true, editing: factor, autoScan: false, autoText: false })
        }
        onSaveFactorText={handleUpdateFactorText}
        onViewReceipt={(factor) => setPreviewFactor(factor)}
        onOpenCompanyLedger={(factor, section) => {
          const paymentId = detailModal?.paymentId;
          setDetailModal(null);
          setFocusTarget({
            factorId: factor.id,
            section: section ?? 'settlements',
            paymentId,
            nonce: Date.now(),
          });
          navigateTo({
            kind: 'company',
            department: factor.department,
            companyId: factor.companyId,
          });
        }}
        onFilterByStatus={(status) => {
          setDetailModal(null);
          if (view.kind === 'stats') {
            setStatsFactorFilters((prev) => ({
              ...prev,
              status: toggleStatusFilter(prev.status, status),
            }));
          } else if (view.kind === 'directory') {
            setDirectoryTabByDept((prev) => ({ ...prev, [view.department]: 'factors' }));
            setDirectoryFiltersByDept((prev) => ({
              ...prev,
              [view.department]: {
                ...prev[view.department],
                status: toggleStatusFilter(prev[view.department].status, status),
              },
            }));
          } else if (view.kind === 'company') {
            setCompanyFiltersById((prev) => {
              const cur = prev[view.companyId] ?? defaultFactorFilterState();
              return {
                ...prev,
                [view.companyId]: { ...cur, status: toggleStatusFilter(cur.status, status) },
              };
            });
          }
        }}
        onFilterByBalanceState={(balanceState) => {
          setDetailModal(null);
          if (view.kind === 'stats') {
            setStatsFactorFilters((prev) => ({
              ...prev,
              balanceState: toggleBalanceFilter(prev.balanceState, balanceState),
            }));
          } else if (view.kind === 'directory') {
            setDirectoryTabByDept((prev) => ({ ...prev, [view.department]: 'factors' }));
            setDirectoryFiltersByDept((prev) => ({
              ...prev,
              [view.department]: {
                ...prev[view.department],
                balanceState: toggleBalanceFilter(prev[view.department].balanceState, balanceState),
              },
            }));
          } else if (view.kind === 'company') {
            setCompanyFiltersById((prev) => {
              const cur = prev[view.companyId] ?? defaultFactorFilterState();
              return {
                ...prev,
                [view.companyId]: {
                  ...cur,
                  balanceState: toggleBalanceFilter(cur.balanceState, balanceState),
                },
              };
            });
          }
        }}
        onFilterByCompany={(companyId) => {
          const targetCompany = snapshot.companies.find((c) => c.id === companyId);
          setDetailModal(null);
          if (view.kind === 'stats') {
            setStatsFactorFilters((prev) => ({
              ...prev,
              companyId: toggleCompanyFilter(prev.companyId, companyId),
            }));
          } else if (view.kind === 'directory') {
            setDirectoryTabByDept((prev) => ({ ...prev, [view.department]: 'factors' }));
            setDirectoryFiltersByDept((prev) => ({
              ...prev,
              [view.department]: {
                ...prev[view.department],
                companyId: toggleCompanyFilter(prev[view.department].companyId, companyId),
              },
            }));
          } else if (targetCompany) {
            setDirectoryTabByDept((prev) => ({
              ...prev,
              [targetCompany.department]: 'factors',
            }));
            setDirectoryFiltersByDept((prev) => ({
              ...prev,
              [targetCompany.department]: {
                ...defaultFactorFilterState(),
                companyId,
              },
            }));
            navigateTo({ kind: 'directory', department: targetCompany.department });
          }
        }}
        onSavePayment={handleSavePayment}
        onDeletePayment={(payment) => setConfirmState({ kind: 'delete_payment', payment })}
      />

      {factorModalCompany && (
        <FactorModal
          open={factorModal.open}
          department={factorModalCompany.department}
          companyName={factorModalCompany.name}
          editingFactor={factorModal.editing}
          serialNumber={
            factorModal.editing ? factorModal.editing.serialNumber : getNextSerialNumber(snapshot.factors)
          }
          autoOpenScan={factorModal.autoScan}
          autoOpenText={factorModal.autoText}
          onClose={() => setFactorModal((prev) => ({ ...prev, open: false }))}
          onOpenSettings={() => {
            setFactorModal((prev) => ({ ...prev, open: false }));
            setDetailModal(null);
            setSettingsOpen(true);
          }}
          onSave={handleSaveFactor}
        />
      )}

      <ReceiptPreviewModal factor={previewFactor} onClose={() => setPreviewFactor(null)} />

      <AddSettlementModal
        open={settlementModal.open}
        companies={snapshot.companies}
        factors={computedFactors}
        editingPayment={settlementModal.editing}
        nextSerialNumber={getNextPaymentSerialNumber(snapshot.payments)}
        initialDepartment={settlementModal.initialDepartment}
        onClose={() => setSettlementModal((prev) => ({ ...prev, open: false }))}
        onSavePayment={handleSavePayment}
      />

      <SettingsModal
        open={settingsOpen}
        storageMode={storageMode}
        cloudAvailable={cloudAvailable}
        cloudUser={cloudUser}
        pendingSyncCount={pendingSyncCount}
        syncing={syncing}
        snapshot={snapshot}
        hasSampleData={hasSampleData}
        hasAnyData={hasAnyData}
        backupVersion={backupVersion}
        onClose={() => setSettingsOpen(false)}
        onSyncNow={
          storageMode === 'cloud' && cloudUser
            ? () => syncCloudData(cloudUser.uid, true)
            : undefined
        }
        onSignOut={handleSignOut}
        onSwitchToCloudAuth={() => void handleSwitchToCloudAuth()}
        onPinUpdated={() => setPinConfigVersion((v) => v + 1)}
        onLoadSampleData={handleLoadSampleData}
        onClearSampleData={handleClearSampleData}
        onRequestResetStore={() => setConfirmState({ kind: 'reset_store' })}
        onImportBundle={handleImportBundle}
        onCreateBackup={handleCreateBackup}
        onRestoreBackup={handleRestoreBackup}
      />

      <ConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.kind === 'delete_company'
            ? tr(`«${confirmState.company.name}» حذف شود؟`, `Delete "${confirmState.company.name}"?`)
            : confirmState?.kind === 'delete_factor'
              ? tr(
                  `فاکتور شماره ${formatNumber(confirmState.factor.serialNumber)} حذف شود؟`,
                  `Delete Factor #${formatNumber(confirmState.factor.serialNumber)}?`
                )
              : confirmState?.kind === 'reset_store'
                ? tr(
                    'همه داده‌ها حذف و برنامه به حالت پیش‌فرض بازگردد؟',
                    'Remove all data and reset app to clean default?'
                  )
                : tr('پرداخت حذف شود؟', 'Delete payment?')
        }
        message={
          confirmState?.kind === 'delete_company'
            ? tr(
                `این عملیات «${confirmState.company.name}» را به‌همراه همه ${formatNumber(confirmState.company.factorCount)} فاکتور مرتبط، پرداخت‌ها و عکس‌های رسید به‌طور دائمی حذف می‌کند.`,
                `This permanently deletes "${confirmState.company.name}" along with all ${formatNumber(confirmState.company.factorCount)} linked factors, payments, and receipt photos.`
              )
            : confirmState?.kind === 'delete_factor'
              ? tr(
                  `این فاکتور، ${formatNumber(confirmState.factor.payments.length)} پرداخت ثبت‌شده آن و هر عکس رسید پیوست‌شده به‌طور دائمی حذف می‌شود.`,
                  `This permanently deletes the factor, its ${formatNumber(confirmState.factor.payments.length)} recorded payments, and any attached receipt photo.`
                )
              : confirmState?.kind === 'reset_store'
                ? tr(
                    'تمام شرکت‌ها، فاکتورها، پرداخت‌ها و عکس‌های رسید فعلی حذف می‌شوند و برنامه تمیز و خالی می‌شود. پیش از پاکسازی، یک نسخه پشتیبان احتیاطی درون مرورگر ذخیره می‌گردد.',
                    'All current companies, factors, payments, and receipt photos will be deleted so the app starts clean and empty. An automatic safety backup will be saved inside your browser first.'
                  )
                : confirmState?.kind === 'delete_payment'
                  ? tr(
                      'این پرداخت حذف می‌شود و باقیمانده فاکتور بلافاصله دوباره محاسبه می‌شود.',
                      'This payment will be deleted and the factor balance will recalculate immediately.'
                    )
                  : ''
        }
        confirmLabel={
          confirmState?.kind === 'reset_store'
            ? tr('پاکسازی و بازنشانی', 'Reset to Clean Default')
            : tr('حذف', 'Delete')
        }
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Lightweight Toast */}
      {toast && (
        <div
          role="status"
          className={`pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border px-4 py-2 text-sm font-medium whitespace-nowrap shadow-sm ${
            toast.kind === 'err'
              ? 'border-red-200 bg-red-600 text-white dark:border-red-800 dark:bg-red-700'
              : 'border-slate-800 bg-slate-900 text-white dark:border-slate-700 dark:bg-slate-800'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
    </CompanyColorProvider>
  );
}
