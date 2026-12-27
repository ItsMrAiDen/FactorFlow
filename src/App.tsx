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
  signOutAccount,
  subscribeAuthUser,
  type CloudUser,
} from './lib/firebaseAuth';
import { formatNumber, generateId, roundCurrency } from './lib/format';
import { cleanCompanyName, findMatchingCompany, inferCompanyRole } from './lib/aiImport';
import { computeCompanies, computeDepartmentSummary, computeFactors } from './lib/compute';
import {
  canUseCloudSync,
  exportJsonBackup,
  parseImportBundle,
  setStorageMode,
  storage,
} from './lib/storage';
import { createBackup, getBackupBundle, listBackups } from './lib/backups';
import { buildSampleData } from './lib/sampleData';
import {
  getMaxSerialNumber,
  getNextSerialNumber,
  normalizeFactorSerials,
  withFactorSerials,
} from './lib/serials';
import { AuthScreen } from './components/AuthScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { Header } from './components/Header';
import { DepartmentSelector } from './components/DepartmentSelector';
import { CompanyDirectory } from './components/CompanyDirectory';
import { CompanyDetail } from './components/CompanyDetail';
import { CompanyModal } from './components/CompanyModal';
import { FactorModal } from './components/FactorModal';
import { QuickImportModal } from './components/QuickImportModal';
import { ReceiptPreviewModal } from './components/ReceiptPreviewModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { StatsDashboard } from './components/StatsDashboard';

type ConfirmState =
  | { kind: 'delete_company'; company: CompanyComputed }
  | { kind: 'delete_factor'; factor: FactorComputed }
  | { kind: 'delete_payment'; payment: Payment }
  | null;

const EMPTY_SNAPSHOT: StoreSnapshot = { companies: [], factors: [], payments: [] };

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => isSessionUnlocked());
  const [view, setView] = useState<AppView>({ kind: 'departments' });
  const [snapshot, setSnapshot] = useState<StoreSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  // Bumped whenever a local backup is written so the settings modal can refresh its list.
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

  // AI quick-import dialog opened from the department page (photo or pasted text).
  const [quickImport, setQuickImport] = useState<{
    open: boolean;
    mode: QuickImportMode;
    department: DepartmentId;
  }>({ open: false, mode: 'text', department: 'medicine' });

  const [previewFactor, setPreviewFactor] = useState<FactorComputed | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const cloudAvailable = useMemo(() => canUseCloudSync(), []);
  const [localOnlyOverride, setLocalOnlyOverrideState] = useState<boolean>(() =>
    getLocalOnlyOverride()
  );
  const [authReady, setAuthReady] = useState<boolean>(
    () => !cloudAvailable || getLocalOnlyOverride()
  );
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [pinConfigVersion, setPinConfigVersion] = useState(0);

  const storageMode = cloudAvailable && !localOnlyOverride ? 'firebase' : 'local';
  setStorageMode(storageMode);

  const deviceHasPin = useMemo(() => {
    void pinConfigVersion;
    return hasStoredPin();
  }, [pinConfigVersion]);

  const pinRequired = storageMode === 'local' ? true : deviceHasPin;
  const backupOwnerId = storageMode === 'firebase' && cloudUser ? cloudUser.uid : 'local';

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Listen to Firebase Auth state whenever Cloud mode is active
  useEffect(() => {
    if (storageMode !== 'firebase') {
      setCloudUser(null);
      setAuthReady(true);
      return;
    }

    let active = true;
    let unsub: (() => void) | null = null;
    setAuthReady(false);

    void subscribeAuthUser(
      (user) => {
        if (!active) return;
        setCloudUser(user);
        setAuthReady(true);
      },
      (err) => {
        if (!active) return;
        setLoadError(err.message || 'خطا در بررسی حساب کاربری.');
        setAuthReady(true);
      }
    ).then((fn) => {
      if (!active) fn();
      else unsub = fn;
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [storageMode]);

  const readyForData =
    storageMode === 'local'
      ? unlocked
      : authReady && cloudUser !== null && (!pinRequired || unlocked);

  // Load initial data once authenticated & unlocked
  useEffect(() => {
    if (!readyForData) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    setLoading(true);
    setLoadError('');

    const init = async () => {
      try {
        const uid = storageMode === 'firebase' ? cloudUser?.uid ?? null : null;
        const unsub = await storage.subscribeIfCloud(
          uid,
          (snap) => {
            if (!active) return;
            setSnapshot(withFactorSerials(snap));
            setLoading(false);
          },
          (err) => {
            if (!active) return;
            setLoadError(err.message || 'خطا در همگام‌سازی ابری.');
            setLoading(false);
          }
        );

        if (unsub) {
          if (!active) {
            unsub();
          } else {
            unsubscribe = unsub;
          }
        } else {
          const data = await storage.loadAll();
          if (!active) return;
          setSnapshot(data);
          setLoading(false);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'بارگذاری داده‌های فروشگاه ناموفق بود.');
        setLoading(false);
      }
    };

    void init();

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [readyForData, storageMode, cloudUser?.uid]);

  // Automatic local self-backup: after data loads or changes, save a versioned
  // snapshot (with receipts) into IndexedDB scoped to the active owner.
  const autoBackupReady = readyForData && !loading && !loadError;
  useEffect(() => {
    if (!autoBackupReady) return;
    const isEmpty =
      snapshot.companies.length === 0 && snapshot.factors.length === 0 && snapshot.payments.length === 0;
    // Never overwrite good history with an empty store.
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
          // Refresh the settings list only when a new backup was actually written.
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

  // Home-page button: download a complete JSON backup (with receipts) so it can
  // be imported on another laptop/phone or kept off-device.
  const handleDownloadBackupFile = async (): Promise<void> => {
    await exportJsonBackup(snapshot, true);
  };

  const handleRestoreBackup = async (id: string): Promise<void> => {
    const bundle = await getBackupBundle(id);
    if (!bundle) throw new Error('پشتیبان موردنظر پیدا نشد.');
    // Safety net: snapshot the current state first so a restore can itself be undone.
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
    // Only replace receipts when the backup actually contains them, so restoring
    // a receipts-less backup never wipes existing receipt images.
    await storage.replaceAll(restored, bundle.receipts);
    if (storageMode === 'local') {
      setSnapshot(restored);
    }
    setBackupVersion((v) => v + 1);
    showToast('داده‌ها با موفقیت از پشتیبان بازیابی شد.');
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
    setStorageMode('local');
    setSnapshot(EMPTY_SNAPSHOT);
    setView({ kind: 'departments' });
    setLoadError('');
    setUnlocked(isSessionUnlocked());
  }, []);

  const handleSwitchToCloudAuth = useCallback(() => {
    setSettingsOpen(false);
    setLocalOnlyOverride(false);
    setLocalOnlyOverrideState(false);
    setStorageMode('firebase');
    setSnapshot(EMPTY_SNAPSHOT);
    setView({ kind: 'departments' });
    setLoadError('');
    setSessionUnlocked(false);
    setUnlocked(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    setSettingsOpen(false);
    setCompanyModal({ open: false, department: 'medicine', editing: null });
    setFactorModal({ open: false, editing: null, autoScan: false, autoText: false });
    setQuickImport((prev) => ({ ...prev, open: false }));
    setPreviewFactor(null);
    setConfirmState(null);
    await signOutAccount();
    setSnapshot(EMPTY_SNAPSHOT);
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
    view.kind === 'departments' || view.kind === 'stats' ? null : view.department;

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

  // Scroll to top when switching views in this SPA
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [view]);

  // Keep view consistent if active company was deleted externally (e.g., cloud sync or sample clear)
  useEffect(() => {
    if (view.kind === 'company' && !loading && !activeCompany) {
      setView({ kind: 'directory', department: view.department });
    }
  }, [view, loading, activeCompany]);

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

    await storage.saveCompany(company);
    if (storageMode === 'local') {
      setSnapshot((prev) => ({
        ...prev,
        companies: editing
          ? prev.companies.map((c) => (c.id === company.id ? company : c))
          : [...prev.companies, company],
      }));
    }
    showToast(editing ? 'اطلاعات شرکت به‌روزرسانی شد.' : `«${company.name}» اضافه شد.`);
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
    if (!activeCompany) return;
    const now = new Date().toISOString();
    const editing = factorModal.editing;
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
          // Sequential number is assigned once and never changes on edit.
          serialNumber: editing.serialNumber,
          totalAmount: roundCurrency(data.totalAmount),
          hasReceipt,
          receiptSizeBytes,
          updatedAt: now,
        }
      : {
          id: factorId,
          department: activeCompany.department,
          companyId: activeCompany.id,
          serialNumber: getNextSerialNumber(snapshot.factors),
          ...data,
          totalAmount: roundCurrency(data.totalAmount),
          hasReceipt,
          receiptSizeBytes,
          createdAt: now,
          updatedAt: now,
        };

    await storage.saveFactor(factor, finalReceipt, removeExistingReceipt);
    if (storageMode === 'local') {
      setSnapshot((prev) => ({
        ...prev,
        factors: editing
          ? prev.factors.map((f) => (f.id === factor.id ? factor : f))
          : [...prev.factors, factor],
      }));
    }
    showToast(
      editing
        ? 'فاکتور به‌روزرسانی شد.'
        : `فاکتور با شماره ترتیبی ${formatNumber(factor.serialNumber)} ذخیره شد.`
    );
  };

  /**
   * Saves a reviewed factor from the AI quick-import dialog: finds the matching
   * company/person in the detected department (or creates it), then records
   * the factor with the next sequential number.
   */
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
      // Do not leave behind an orphan company when the factor itself failed to save.
      if (createdCompany && company) {
        try {
          await storage.deleteCompanyCascade(company.id, [], []);
        } catch (cleanupErr) {
          console.warn('Cleanup of orphan company failed:', cleanupErr);
        }
      }
      throw err;
    }

    if (storageMode === 'local') {
      setSnapshot((prev) => ({
        companies: createdCompany ? [...prev.companies, company] : prev.companies,
        factors: [...prev.factors, factor],
        payments: prev.payments,
      }));
    }

    showToast(
      `فاکتور با شماره ترتیبی ${formatNumber(factor.serialNumber)} برای «${company.name}» ثبت شد.`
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
          datePaid: data.datePaid,
          amount: roundCurrency(data.amount),
          method: data.method,
          reference: data.reference,
          notes: data.notes,
          createdAt: now,
          updatedAt: now,
        };

    await storage.savePayment(payment);
    if (storageMode === 'local') {
      setSnapshot((prev) => ({
        ...prev,
        payments: existing
          ? prev.payments.map((p) => (p.id === payment.id ? payment : p))
          : [...prev.payments, payment],
      }));
    }
    showToast(existing ? 'پرداخت به‌روزرسانی شد.' : 'پرداخت ثبت شد.');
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
        if (storageMode === 'local') {
          setSnapshot((prev) => ({
            companies: prev.companies.filter((c) => c.id !== companyId),
            factors: prev.factors.filter((f) => !factorIdSet.has(f.id)),
            payments: prev.payments.filter((p) => !paymentIdSet.has(p.id)),
          }));
        }
        if (view.kind === 'company' && view.companyId === companyId) {
          setView({ kind: 'directory', department: view.department });
        }
        showToast(`«${confirmState.company.name}» حذف شد.`);
      } else if (confirmState.kind === 'delete_factor') {
        const factorId = confirmState.factor.id;
        const paymentIds = snapshot.payments
          .filter((p) => p.factorId === factorId)
          .map((p) => p.id);
        const paymentIdSet = new Set(paymentIds);

        await storage.deleteFactorCascade(factorId, paymentIds);
        if (storageMode === 'local') {
          setSnapshot((prev) => ({
            ...prev,
            factors: prev.factors.filter((f) => f.id !== factorId),
            payments: prev.payments.filter((p) => !paymentIdSet.has(p.id)),
          }));
        }
        showToast('فاکتور حذف شد.');
      } else if (confirmState.kind === 'delete_payment') {
        const paymentId = confirmState.payment.id;
        await storage.deletePayment(paymentId);
        if (storageMode === 'local') {
          setSnapshot((prev) => ({
            ...prev,
            payments: prev.payments.filter((p) => p.id !== paymentId),
          }));
        }
        showToast('پرداخت حذف شد.');
      }
      setConfirmState(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'حذف ناموفق بود.', 'err');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleLoadSampleData = async () => {
    const baseSample = buildSampleData();
    // Sample factors always have numbers 1..N; shift them after the user's own
    // factors so loading samples into a non-empty store never creates duplicates.
    const offset = getMaxSerialNumber(snapshot.factors.filter((f) => !f.isSample));
    const sample: StoreSnapshot =
      offset > 0
        ? {
            ...baseSample,
            factors: baseSample.factors.map((f) => ({
              ...f,
              serialNumber: f.serialNumber + offset,
            })),
          }
        : baseSample;
    await storage.bulkPutSnapshot(sample);
    if (storageMode === 'local') {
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
    }
    showToast('داده‌های نمونه داروخانه بارگذاری شد.');
  };

  const handleClearSampleData = async () => {
    const cIds = snapshot.companies.filter((c) => c.isSample).map((c) => c.id);
    const fIds = snapshot.factors.filter((f) => f.isSample).map((f) => f.id);
    const pIds = snapshot.payments.filter((p) => p.isSample).map((p) => p.id);
    const cSet = new Set(cIds);
    const fSet = new Set(fIds);
    const pSet = new Set(pIds);

    await storage.deleteSampleData(cIds, fIds, pIds);
    if (storageMode === 'local') {
      setSnapshot((prev) => ({
        companies: prev.companies.filter((c) => !cSet.has(c.id)),
        factors: prev.factors.filter((f) => !fSet.has(f.id)),
        payments: prev.payments.filter((p) => !pSet.has(p.id)),
      }));
    }
    showToast('داده‌های نمونه پاک شد.');
  };

  const handleImportBundle = async (rawJson: string, replaceExisting: boolean) => {
    const bundle = parseImportBundle(rawJson);
    // Keep a safety copy of the current data before an import touches it.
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
    if (replaceExisting) {
      await storage.replaceAll(snap, bundle.receipts);
      if (storageMode === 'local') {
        setSnapshot(snap);
      }
    } else {
      await storage.bulkPutSnapshot(snap, bundle.receipts);
      if (storageMode === 'local') {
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
    }
    setBackupVersion((v) => v + 1);
    showToast('پشتیبان با موفقیت وارد شد.');
  };

  // Cloud Auth Gate
  if (storageMode === 'firebase') {
    if (!authReady) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
          <p className="text-sm font-medium">در حال بررسی حساب کاربری...</p>
        </main>
      );
    }
    if (!cloudUser) {
      return <AuthScreen onUseLocalMode={handleUseLocalMode} />;
    }
  }

  // Optional (Cloud) or Required (Local) PIN Privacy Gate
  if (pinRequired && !unlocked) {
    return (
      <PinLockScreen
        onUnlock={handleUnlock}
        accountLabel={storageMode === 'firebase' ? cloudUser?.email : undefined}
        onSignOut={storageMode === 'firebase' ? () => void handleSignOut() : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md"
      >
        رفتن به محتوای اصلی
      </a>
      <Header
        activeDepartment={activeDepartment}
        statsActive={view.kind === 'stats'}
        storageMode={storageMode}
        accountLabel={cloudUser ? cloudUser.displayName || cloudUser.email : null}
        showLockButton={pinRequired}
        onGoHome={() => setView({ kind: 'departments' })}
        onOpenStats={() => setView({ kind: 'stats', scope: 'all' })}
        onSwitchDepartment={(dept) => setView({ kind: 'directory', department: dept })}
        onOpenSettings={() => setSettingsOpen(true)}
        onLock={handleLock}
      />

      <main id="main-content" tabIndex={-1} className="pb-12 outline-none">
        {loading ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
            <p className="text-sm font-medium">در حال بارگذاری FactorFlow...</p>
          </div>
        ) : loadError ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
            <h1 className="text-base font-bold text-red-700">بارگذاری داده‌ها ناموفق بود</h1>
            <p className="mt-2 text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              بارگذاری مجدد صفحه
            </button>
          </div>
        ) : view.kind === 'departments' ? (
          <DepartmentSelector
            medicineSummary={medicineSummary}
            cosmeticsSummary={cosmeticsSummary}
            hasAnyData={hasAnyData}
            onSelect={(department) => setView({ kind: 'directory', department })}
            onOpenStats={() => setView({ kind: 'stats', scope: 'all' })}
            onLoadSampleData={() => void handleLoadSampleData()}
            onCreateBackup={handleCreateBackup}
            onDownloadBackup={handleDownloadBackupFile}
          />
        ) : view.kind === 'stats' ? (
          <StatsDashboard
            scope={view.scope}
            companies={snapshot.companies}
            factors={computedFactors}
            onScopeChange={(scope) => setView({ kind: 'stats', scope })}
            onBack={() => setView({ kind: 'departments' })}
            onSelectCompany={(department, companyId) =>
              setView({ kind: 'company', department, companyId })
            }
            onLoadSampleData={() => void handleLoadSampleData()}
          />
        ) : view.kind === 'directory' ? (
          <CompanyDirectory
            department={view.department}
            summary={view.department === 'medicine' ? medicineSummary : cosmeticsSummary}
            companies={activeCompanies}
            onBack={() => setView({ kind: 'departments' })}
            onOpenStats={() => setView({ kind: 'stats', scope: view.department })}
            onSelectCompany={(companyId) =>
              setView({ kind: 'company', department: view.department, companyId })
            }
            onAddCompany={() =>
              setCompanyModal({ open: true, department: view.department, editing: null })
            }
            onEditCompany={(company) =>
              setCompanyModal({ open: true, department: view.department, editing: company })
            }
            onDeleteCompany={(company) => setConfirmState({ kind: 'delete_company', company })}
            onQuickImport={(mode) =>
              setQuickImport({ open: true, mode, department: view.department })
            }
          />
        ) : activeCompany ? (
          <CompanyDetail
            company={activeCompany}
            factors={activeCompanyFactors}
            onBack={() => setView({ kind: 'directory', department: activeCompany.department })}
            onEditCompany={() =>
              setCompanyModal({
                open: true,
                department: activeCompany.department,
                editing: activeCompany,
              })
            }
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
            onDeleteFactor={(factor) => setConfirmState({ kind: 'delete_factor', factor })}
            onViewReceipt={(factor) => setPreviewFactor(factor)}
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

      {activeCompany && (
        <FactorModal
          open={factorModal.open}
          department={activeCompany.department}
          companyName={activeCompany.name}
          editingFactor={factorModal.editing}
          serialNumber={
            factorModal.editing ? factorModal.editing.serialNumber : getNextSerialNumber(snapshot.factors)
          }
          autoOpenScan={factorModal.autoScan}
          autoOpenText={factorModal.autoText}
          onClose={() => setFactorModal((prev) => ({ ...prev, open: false }))}
          onOpenSettings={() => {
            setFactorModal((prev) => ({ ...prev, open: false }));
            setSettingsOpen(true);
          }}
          onSave={handleSaveFactor}
        />
      )}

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
          setView({ kind: 'company', department, companyId });
        }}
      />

      <ReceiptPreviewModal factor={previewFactor} onClose={() => setPreviewFactor(null)} />

      <SettingsModal
        open={settingsOpen}
        storageMode={storageMode}
        cloudAvailable={cloudAvailable}
        cloudUser={cloudUser}
        snapshot={snapshot}
        hasSampleData={hasSampleData}
        backupVersion={backupVersion}
        onClose={() => setSettingsOpen(false)}
        onSignOut={handleSignOut}
        onSwitchToCloudAuth={handleSwitchToCloudAuth}
        onPinUpdated={() => setPinConfigVersion((v) => v + 1)}
        onLoadSampleData={handleLoadSampleData}
        onClearSampleData={handleClearSampleData}
        onImportBundle={handleImportBundle}
        onCreateBackup={handleCreateBackup}
        onRestoreBackup={handleRestoreBackup}
      />

      <ConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.kind === 'delete_company'
            ? `«${confirmState.company.name}» حذف شود؟`
            : confirmState?.kind === 'delete_factor'
              ? `فاکتور شماره ${formatNumber(confirmState.factor.serialNumber)} حذف شود؟`
              : 'پرداخت حذف شود؟'
        }
        message={
          confirmState?.kind === 'delete_company'
            ? `این عملیات «${confirmState.company.name}» را به‌همراه همه ${formatNumber(confirmState.company.factorCount)} فاکتور مرتبط، پرداخت‌ها و عکس‌های رسید به‌طور دائمی حذف می‌کند.`
            : confirmState?.kind === 'delete_factor'
              ? `این فاکتور، ${formatNumber(confirmState.factor.payments.length)} پرداخت ثبت‌شده آن و هر عکس رسید پیوست‌شده به‌طور دائمی حذف می‌شود.`
              : confirmState?.kind === 'delete_payment'
                ? 'این پرداخت حذف می‌شود و باقیمانده فاکتور بلافاصله دوباره محاسبه می‌شود.'
                : ''
        }
        confirmLabel="حذف"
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
              ? 'border-red-200 bg-red-600 text-white'
              : 'border-slate-800 bg-slate-900 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
