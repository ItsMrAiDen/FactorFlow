import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  StickyNote,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  type CompanyComputed,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { useCompanyColor } from '../lib/companyColors';
import { useCurrency } from '../lib/currency';
import { buildDuplicateFactorIds } from '../lib/duplicates';
import {
  clearFactorFilters,
  computeFactorFilterCounts,
  defaultFactorFilterState,
  hasActiveFactorFilters,
  matchesFactorFilter,
  sortComputedFactors,
  toggleBalanceFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from '../lib/factorFilters';
import {
  formatDateGregorian,
  formatDateJalali,
  formatDateShort,
  formatNumber,
  formatPercent,
  roundCurrency,
} from '../lib/format';
import {
  getCompanyRoleLabel,
  getDepartmentMeta,
  useLang,
} from '../lib/i18n';
import { Money } from './Money';
import { CompanyAnalytics } from './CompanyAnalytics';
import { EditableFactorTextCards } from './EditableFactorTextCards';
import {
  DuplicateBadge,
  FactorFilterBar,
  FactorSortSelect,
  FilterableBalancePill,
  FilterableStatusPill,
  HasNoteBadge,
  NOTED_CARD_CLASS,
  NOTED_ROW_CLASS,
  SortableTh,
} from './FactorFilterBar';
import { SettlementsPanel } from './SettlementsPanel';
import { defaultAnalyticsUiState, type AnalyticsUiState } from '../lib/analytics';

export interface CompanyFocusTarget {
  factorId: string;
  section?: 'details' | 'settlements';
  paymentId?: string;
  nonce: number;
}

interface CompanyDetailProps {
  company: CompanyComputed;
  factors: FactorComputed[];
  /** Optional store-wide factors for duplicate detection. */
  allFactors?: FactorComputed[];
  focusTarget?: CompanyFocusTarget | null;
  factorFilters?: FactorFilterState;
  onFactorFiltersChange?: (next: FactorFilterState) => void;
  onBack: () => void;
  onEditCompany: () => void;
  onSaveCompanyNotes: (company: CompanyComputed, notes: string) => Promise<void>;
  onAddFactor: (mode: 'manual' | 'scan' | 'text') => void;
  onEditFactor: (factor: FactorComputed) => void;
  onSaveFactorText: (
    factor: FactorComputed,
    patch: { items: string; notes: string }
  ) => Promise<void>;
  onDeleteFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
  onOpenFactorModal?: (factor: FactorComputed, paymentId?: string) => void;
  onSavePayment: (
    factor: FactorComputed,
    data: {
      id?: string;
      datePaid: string;
      amount: number;
      method: PaymentMethod;
      reference: string;
      notes: string;
    }
  ) => Promise<void>;
  onDeletePayment: (payment: Payment) => void;
}

interface ExpandedFactorDrawerProps {
  factor: FactorComputed;
  isMed: boolean;
  idPrefix: string;
  highlightedPaymentId?: string;
  onEditFactor: (factor: FactorComputed) => void;
  onSaveFactorText: (
    factor: FactorComputed,
    patch: { items: string; notes: string }
  ) => Promise<void>;
  onViewReceipt: (factor: FactorComputed) => void;
  onSavePayment: CompanyDetailProps['onSavePayment'];
  onDeletePayment: (payment: Payment) => void;
}

function ExpandedFactorDrawer({
  factor,
  isMed,
  idPrefix,
  highlightedPaymentId,
  onEditFactor,
  onSaveFactorText,
  onViewReceipt,
  onSavePayment,
  onDeletePayment,
}: ExpandedFactorDrawerProps) {
  const { tr } = useLang();
  return (
    <div className="space-y-3 border-t border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:p-4">
      {/* Inline-Editable Full Products / Items & Notes */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
            <Package className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>{tr('شرح کامل محصولات و توضیحات فاکتور', 'Full Products, Items & Factor Details')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {factor.hasReceipt && (
              <button
                type="button"
                onClick={() => onViewReceipt(factor)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {tr('مشاهده عکس رسید', 'View Receipt')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditFactor(factor)}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              {tr('ویرایش کامل فاکتور', 'Edit Full Factor')}
            </button>
          </div>
        </div>

        <EditableFactorTextCards
          factor={factor}
          variant="drawer"
          idPrefix={idPrefix}
          onSaveFactorText={onSaveFactorText}
        />
      </div>

      {/* Settlement Payments Panel */}
      <SettlementsPanel
        factor={factor}
        isMed={isMed}
        idPrefix={idPrefix}
        highlightedPaymentId={highlightedPaymentId}
        onSavePayment={onSavePayment}
        onDeletePayment={onDeletePayment}
      />
    </div>
  );
}

export function CompanyDetail({
  company,
  factors,
  allFactors,
  focusTarget,
  factorFilters,
  onFactorFiltersChange,
  onBack,
  onEditCompany,
  onSaveCompanyNotes,
  onAddFactor,
  onEditFactor,
  onSaveFactorText,
  onDeleteFactor,
  onViewReceipt,
  onOpenFactorModal,
  onSavePayment,
  onDeletePayment,
}: CompanyDetailProps) {
  const { lang, isFa, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const [localFilter, setLocalFilter] = useState<FactorFilterState>(() =>
    defaultFactorFilterState('factor_num_desc')
  );
  const activeFilter = factorFilters ?? localFilter;
  const setActiveFilter = onFactorFiltersChange ?? setLocalFilter;
  const [expandedFactorId, setExpandedFactorId] = useState<string | null>(null);
  const [highlightedPaymentId, setHighlightedPaymentId] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<'factors' | 'analytics'>('factors');
  const [returnTab, setReturnTab] = useState<'analytics' | null>(null);
  const [analyticsUi, setAnalyticsUi] = useState<AnalyticsUiState>(() => defaultAnalyticsUiState());
  const [editingCompanyNote, setEditingCompanyNote] = useState(false);
  const [companyNoteDraft, setCompanyNoteDraft] = useState('');
  const [savingCompanyNote, setSavingCompanyNote] = useState(false);
  const [companyNoteError, setCompanyNoteError] = useState('');
  const companyNoteInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setEditingCompanyNote(false);
    setCompanyNoteDraft('');
    setCompanyNoteError('');
  }, [company.id]);

  useEffect(() => {
    if (!editingCompanyNote) return;
    const t = setTimeout(() => {
      const el = companyNoteInputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 20);
    return () => clearTimeout(t);
  }, [editingCompanyNote]);

  const commitCompanyNote = async () => {
    if (savingCompanyNote) return;
    const nextNotes = companyNoteDraft.trim();
    if (nextNotes === company.notes) {
      setEditingCompanyNote(false);
      setCompanyNoteError('');
      return;
    }
    setSavingCompanyNote(true);
    setCompanyNoteError('');
    try {
      await onSaveCompanyNotes(company, nextNotes);
      setEditingCompanyNote(false);
    } catch (err) {
      setCompanyNoteError(
        err instanceof Error ? err.message : tr('ذخیره یادداشت ناموفق بود.', 'Failed to save note.')
      );
    } finally {
      setSavingCompanyNote(false);
    }
  };

  useEffect(() => {
    if (!focusTarget) return;
    setTab((currentTab) => {
      if (currentTab === 'analytics') {
        setReturnTab('analytics');
      }
      return 'factors';
    });
    setActiveFilter(clearFactorFilters(activeFilter));
    setExpandedFactorId(focusTarget.factorId);
    setHighlightedPaymentId(focusTarget.paymentId);
    const timer = setTimeout(() => {
      const prefix =
        typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'detail-dt-' : 'detail-mob-';
      const targetEl =
        focusTarget.section === 'settlements'
          ? document.getElementById(`${prefix}settlements-panel-${focusTarget.factorId}`) ??
            document.getElementById(`${prefix}factor-${focusTarget.factorId}`)
          : document.getElementById(`${prefix}factor-${focusTarget.factorId}`);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
    return () => clearTimeout(timer);
  }, [focusTarget]);

  const handleBackClick = () => {
    if (returnTab) {
      setTab(returnTab);
      setReturnTab(null);
      setExpandedFactorId(null);
      setHighlightedPaymentId(undefined);
      return;
    }
    onBack();
  };

  const isMed = company.department === 'medicine';
  const BackArrow = isFa ? ArrowRight : ArrowLeft;
  const companyColor = useCompanyColor(company.id, company.department);

  const duplicateIds = useMemo(
    () => buildDuplicateFactorIds(allFactors ?? factors),
    [allFactors, factors]
  );

  const filterCounts = useMemo(
    () => computeFactorFilterCounts(factors, duplicateIds),
    [factors, duplicateIds]
  );

  const filteredFactors = useMemo(() => {
    const matches = factors.filter((f) =>
      matchesFactorFilter(f, activeFilter, company.name, duplicateIds)
    );
    return sortComputedFactors(matches, activeFilter.sortMode, undefined, lang);
  }, [factors, activeFilter, company.name, duplicateIds, lang]);

  const handleSort = (sortMode: FactorFilterState['sortMode']) => {
    setActiveFilter({ ...activeFilter, sortMode });
  };

  const filteredTotals = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const f of filteredFactors) {
      totalBilled += f.totalAmount;
      totalPaid += f.paidAmount;
      totalRemaining += f.remainingAmount;
    }
    return {
      totalBilled: roundCurrency(totalBilled),
      totalPaid: roundCurrency(totalPaid),
      totalRemaining: roundCurrency(totalRemaining),
    };
  }, [filteredFactors]);

  const handleToggleStatus = (status: FactorComputed['status']) => {
    setActiveFilter({
      ...activeFilter,
      status: toggleStatusFilter(activeFilter.status, status),
    });
  };

  const handleToggleBalance = (balanceState: FactorFilterState['balanceState']) => {
    if (balanceState === 'all') return;
    setActiveFilter({
      ...activeFilter,
      balanceState: toggleBalanceFilter(activeFilter.balanceState, balanceState),
    });
  };

  const paidPct =
    company.totalBilled > 0
      ? Math.min(100, Math.round((company.totalPaid / company.totalBilled) * 100))
      : 0;
  const remainingPct = company.totalBilled > 0 ? Math.max(0, 100 - paidPct) : 0;

  // Overpayments change who owes whom: track both directions separately.
  let overpaidOwedToUs = 0;
  let overpaidWeOwe = 0;
  for (const f of factors) {
    const state = getFactorBalanceState(f);
    if (state === 'overpaid_we_are_owed') overpaidOwedToUs += f.overpaidAmount;
    else if (state === 'overpaid_we_owe') overpaidWeOwe += f.overpaidAmount;
  }
  overpaidOwedToUs = roundCurrency(overpaidOwedToUs);
  overpaidWeOwe = roundCurrency(overpaidWeOwe);

  const toggleExpand = (id: string) => {
    setExpandedFactorId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-5 sm:py-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleBackClick}
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت', 'Back')}
            title={tr('بازگشت', 'Back')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`h-3.5 w-3.5 shrink-0 rounded-full ${companyColor.dot}`}
                aria-hidden="true"
              />
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">{company.name}</h1>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {getCompanyRoleLabel(company.role, lang)}
              </span>
              <button
                type="button"
                onClick={onEditCompany}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Pencil className="h-3 w-3" />
                {tr('ویرایش', 'Edit')}
              </button>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{getDepartmentMeta(company.department, lang).name}</span>
              {company.phone && (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <Phone className="h-3 w-3" />
                  {company.phone}
                </span>
              )}
            </div>

            {/* Inline Supplier Notes Editor */}
            <div className="mt-2">
              {editingCompanyNote ? (
                <div className="max-w-xl space-y-2 rounded-xl border border-teal-500/70 bg-white p-2.5 dark:border-teal-600/80 dark:bg-slate-900">
                  <textarea
                    ref={companyNoteInputRef}
                    id="company-inline-note-input"
                    rows={2}
                    value={companyNoteDraft}
                    onChange={(e) => setCompanyNoteDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingCompanyNote(false);
                        setCompanyNoteError('');
                      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void commitCompanyNote();
                      }
                    }}
                    placeholder={tr(
                      'شرایط پرداخت، نام ویزیتور، روز تحویل...',
                      'Payment terms, sales rep name, delivery days...'
                    )}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500 dark:focus:bg-slate-950"
                  />
                  {companyNoteError && (
                    <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {companyNoteError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCompanyNote(false);
                        setCompanyNoteError('');
                      }}
                      disabled={savingCompanyNote}
                      className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <X className="h-3.5 w-3.5" />
                      {tr('انصراف', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      id="company-inline-note-save"
                      onClick={() => void commitCompanyNote()}
                      disabled={savingCompanyNote}
                      className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {savingCompanyNote ? tr('در حال ذخیره...', 'Saving...') : tr('ذخیره یادداشت', 'Save Note')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  id="company-inline-note-edit"
                  onClick={() => {
                    setCompanyNoteDraft(company.notes);
                    setCompanyNoteError('');
                    setEditingCompanyNote(true);
                  }}
                  className="inline-flex max-w-xl items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 px-2.5 py-1 text-start text-xs text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50/70 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/40 dark:hover:text-slate-100"
                >
                  <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
                  <span className="line-clamp-2 break-words">
                    {company.notes || tr('افزودن یادداشت شرکت...', 'Add supplier note...')}
                  </span>
                  <Pencil className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onAddFactor('scan')}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:flex-none"
          >
            <Camera className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span>{tr('اسکن عکس فاکتور', 'Scan Factor Photo')}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddFactor('text')}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:flex-none"
          >
            <FileText className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span>{tr('ورود متن فاکتور', 'Import Text')}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddFactor('manual')}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white sm:flex-none ${
              isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>{tr('افزودن فاکتور', 'Add Factor')}</span>
          </button>
        </div>
      </div>

      {/* Pure CSS Paid vs Remaining Visual Bar */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {tr('مجموع فاکتورها', 'Total Billed')}
            </div>
            <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100 sm:text-xl">
              <Money amount={company.totalBilled} />
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {tr('پرداخت‌شده', 'Paid')}
            </div>
            <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400 sm:text-xl">
              <Money amount={company.totalPaid} rialClassName="text-emerald-600/70 dark:text-emerald-400/75" />
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {tr('باقیمانده', 'Remaining')}
            </div>
            <div
              className={`mt-0.5 text-lg font-bold tabular-nums sm:text-xl ${
                company.totalRemaining > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <Money
                amount={company.totalRemaining}
                rialClassName={company.totalRemaining > 0 ? 'text-red-400 dark:text-red-400/80' : 'text-emerald-600/70 dark:text-emerald-400/75'}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {company.totalBilled > 0 ? (
            <>
              <div
                className="h-full bg-emerald-600"
                style={{ width: `${paidPct}%` }}
                title={`${tr('پرداخت‌شده:', 'Paid:')} ${formatPrimary(company.totalPaid)} (${formatPercent(paidPct)})`}
              />
              <div
                className="h-full bg-red-500"
                style={{ width: `${remainingPct}%` }}
                title={`${tr('باقیمانده:', 'Remaining:')} ${formatPrimary(company.totalRemaining)} (${formatPercent(remainingPct)})`}
              />
            </>
          ) : (
            <div className="h-full w-full bg-slate-200 dark:bg-slate-700" />
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              {tr('پرداخت‌شده', 'Paid')} ({formatPercent(paidPct)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              {tr('باقیمانده', 'Remaining')} ({formatPercent(remainingPct)})
            </span>
          </div>
          <span>
            {formatNumber(company.factorCount)}{' '}
            {tr('فاکتور', company.factorCount === 1 ? 'factor' : 'factors')} ·{' '}
            {formatNumber(company.settledCount)} {tr('تسویه‌شده', 'settled')} ·{' '}
            {formatNumber(company.unsettledCount)} {tr('باز', 'open')}
          </span>
        </div>

        {(overpaidOwedToUs > 0.005 || overpaidWeOwe > 0.005) && (
          <div className="mt-3 space-y-2">
            {overpaidOwedToUs > 0.005 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900 dark:border-indigo-800/80 dark:bg-indigo-950/50 dark:text-indigo-200">
                <span className="font-semibold">
                  {tr(
                    'طلب ما از این تأمین‌کننده (اضافه‌پرداخت روی فاکتورهای تسویه‌شده)',
                    'Owed to us by supplier (overpayment on settled factors)'
                  )}
                </span>
                <Money amount={overpaidOwedToUs} className="font-bold text-indigo-800 dark:text-indigo-300" />
              </div>
            )}
            {overpaidWeOwe > 0.005 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200">
                <span className="font-semibold">
                  {tr(
                    'بدهی ما به این تأمین‌کننده (اضافه‌پرداخت آن‌ها روی فاکتورهای تسویه‌شده)',
                    'We owe supplier (overpayment received on settled factors)'
                  )}
                </span>
                <Money amount={overpaidWeOwe} className="font-bold text-rose-800 dark:text-rose-300" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={tr('بخش‌های صفحه شرکت', 'Company sections')}
        className="mt-4 flex w-full rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'factors'}
          onClick={() => {
            setTab('factors');
            setReturnTab(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold sm:flex-none sm:text-sm ${
            tab === 'factors'
              ? isMed
                ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-600'
                : 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <Receipt className="h-4 w-4" />
          <span>{tr('فاکتورها و تسویه‌ها', 'Factors & Settlements')}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
              tab === 'factors' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {formatNumber(factors.length)}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'analytics'}
          onClick={() => {
            setTab('analytics');
            setReturnTab(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold sm:flex-none sm:text-sm ${
            tab === 'analytics'
              ? isMed
                ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-600'
                : 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <ChartColumn className="h-4 w-4" />
          <span>{tr('تحلیل و آمار', 'Analytics')}</span>
        </button>
      </div>

      {tab === 'analytics' ? (
        <CompanyAnalytics
          company={company}
          factors={factors}
          uiState={analyticsUi}
          onUiStateChange={setAnalyticsUi}
          onEditFactor={(factorId) => {
            const match = factors.find((f) => f.id === factorId);
            if (match) onEditFactor(match);
          }}
          onSelectFactor={(factorId, paymentId) => {
            const match = factors.find((f) => f.id === factorId);
            if (match && onOpenFactorModal) {
              onOpenFactorModal(match, paymentId);
              return;
            }
            setReturnTab('analytics');
            setTab('factors');
            setExpandedFactorId(factorId);
            setHighlightedPaymentId(paymentId);
          }}
        />
      ) : (
        <>
      {/* Search + Sort Bar */}
      <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="search"
              value={activeFilter.search}
              onChange={(e) => setActiveFilter({ ...activeFilter, search: e.target.value })}
              placeholder={tr(
                'جستجوی شماره ترتیبی، شماره فاکتور یا نام کالا...',
                'Search serial #, factor #, or items...'
              )}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
            />
          </div>

          <FactorSortSelect
            value={activeFilter.sortMode}
            onChange={(sortMode) => setActiveFilter({ ...activeFilter, sortMode })}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'روی وضعیت یا جهت کلیک کنید تا فاکتورهای هم‌وضعیت فیلتر شوند.',
            'Click any status or direction badge to filter matching factors.'
          )}
        </p>
      </div>

      {/* Status & Direction Filter Bar */}
      {factors.length > 0 && (
        <div className="mt-3">
          <FactorFilterBar
            state={activeFilter}
            counts={filterCounts}
            filteredCount={filteredFactors.length}
            totalCount={factors.length}
            filteredTotals={hasActiveFactorFilters(activeFilter) ? filteredTotals : undefined}
            department={company.department}
            onChange={setActiveFilter}
          />
        </div>
      )}

      {/* Factors Empty State */}
      {filteredFactors.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Receipt className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            {factors.length === 0
              ? tr('هنوز فاکتوری ثبت نشده است', 'No factors recorded yet')
              : tr('فاکتوری با این جستجو پیدا نشد', 'No matching factors found')}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {factors.length === 0
              ? tr(
                  'فاکتور را دستی اضافه کنید، متن آن را بچسبانید یا از عکس آن برای اسکن خودکار استفاده کنید.',
                  'Add a factor manually, paste invoice text, or scan a photo.'
                )
              : tr(
                  'شماره ترتیبی، شماره فاکتور یا نام کالای دیگری را امتحان کنید.',
                  'Try another serial number, factor number, or product name.'
                )}
          </p>
          {factors.length === 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onAddFactor('manual')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                }`}
              >
                <Plus className="h-4 w-4" />
                {tr('افزودن فاکتور', 'Add Factor')}
              </button>
              <button
                type="button"
                onClick={() => onAddFactor('scan')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Camera className="h-4 w-4" />
                {tr('اسکن عکس', 'Scan Photo')}
              </button>
              <button
                type="button"
                onClick={() => onAddFactor('text')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FileText className="h-4 w-4" />
                {tr('ورود متن', 'Import Text')}
              </button>
            </div>
          ) : (
            hasActiveFactorFilters(activeFilter) && (
              <button
                type="button"
                onClick={() => setActiveFilter(clearFactorFilters(activeFilter))}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {tr('پاک‌کردن همه فیلترها', 'Clear All Filters')}
              </button>
            )
          )}
        </div>
      ) : (
        <>
          {/* Compact Non-Clipping Desktop Table (lg+) */}
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/70">
                  <th className="w-7 px-2 py-2.5" />
                  <SortableTh column="date" sortMode={activeFilter.sortMode} onSort={handleSort}>
                    {tr('تاریخ', 'Date')}
                  </SortableTh>
                  <SortableTh column="factorNumber" sortMode={activeFilter.sortMode} onSort={handleSort}>
                    {tr('شماره فاکتور / ثبت', 'Invoice #')}
                  </SortableTh>
                  <th className="px-2 py-2.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {tr('اقلام / یادداشت', 'Items / Note')}
                  </th>
                  <SortableTh column="direction" sortMode={activeFilter.sortMode} onSort={handleSort}>
                    {tr('جهت', 'Dir')}
                  </SortableTh>
                  <SortableTh column="total" sortMode={activeFilter.sortMode} onSort={handleSort} className="text-end">
                    {tr('مبلغ کل', 'Total')}
                  </SortableTh>
                  <SortableTh column="paid" sortMode={activeFilter.sortMode} onSort={handleSort} className="text-end">
                    {tr('پرداختی', 'Paid')}
                  </SortableTh>
                  <SortableTh column="remaining" sortMode={activeFilter.sortMode} onSort={handleSort} className="text-end">
                    {tr('باقیمانده', 'Remaining')}
                  </SortableTh>
                  <SortableTh column="status" sortMode={activeFilter.sortMode} onSort={handleSort}>
                    {tr('وضعیت', 'Status')}
                  </SortableTh>
                  <th className="px-2 py-2.5 text-end text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {tr('عملیات', 'Actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredFactors.map((f) => {
                  const expanded = expandedFactorId === f.id;
                  const hasNotes = Boolean(f.notes.trim());
                  const isDup = duplicateIds.has(f.id);
                  return (
                    <Fragment key={f.id}>
                      <tr
                        id={`detail-dt-factor-${f.id}`}
                        onClick={() => toggleExpand(f.id)}
                        className={`cursor-pointer transition-colors ${
                          hasNotes
                            ? NOTED_ROW_CLASS
                            : expanded
                              ? 'bg-slate-50 dark:bg-slate-800/60'
                              : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-2 py-2.5 text-slate-500 dark:text-slate-400">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(f.id);
                            }}
                            aria-expanded={expanded}
                            aria-label={
                              expanded
                                ? tr(
                                    `بستن تسویه‌های فاکتور ${formatNumber(f.serialNumber)}`,
                                    `Collapse settlements for factor #${f.serialNumber}`
                                  )
                                : tr(
                                    `نمایش تسویه‌های فاکتور ${formatNumber(f.serialNumber)}`,
                                    `Expand settlements for factor #${f.serialNumber}`
                                  )
                            }
                            className="rounded-md p-0.5 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                          >
                            {expanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap text-[11px] font-medium text-slate-700 tabular-nums dark:text-slate-200">
                          <div>{formatDateJalali(f.date)}</div>
                          <div className="text-[10px] font-normal text-slate-400">
                            {formatDateGregorian(f.date)}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-slate-900 tabular-nums dark:text-slate-50">
                              {f.factorNumber || `#${formatNumber(f.serialNumber)}`}
                            </span>
                            {isDup && (
                              <DuplicateBadge
                                active={activeFilter.duplicatesOnly}
                                onClick={() =>
                                  setActiveFilter({
                                    ...activeFilter,
                                    duplicatesOnly: !activeFilter.duplicatesOnly,
                                  })
                                }
                              />
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {tr('ترتیب ثبت:', 'Entry')} #{formatNumber(f.serialNumber)}
                          </div>
                        </td>
                        <td className="max-w-[200px] px-2 py-2.5 text-[11px] text-slate-700 dark:text-slate-200">
                          <div className="line-clamp-2">{f.items || '—'}</div>
                          {hasNotes && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <HasNoteBadge
                                active={activeFilter.hasNotesOnly}
                                notePreview={f.notes}
                                onClick={() =>
                                  setActiveFilter({
                                    ...activeFilter,
                                    hasNotesOnly: !activeFilter.hasNotesOnly,
                                  })
                                }
                              />
                              <span className="truncate text-[10px] font-medium text-red-700 dark:text-red-300">
                                {f.notes}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <FilterableBalancePill
                            factor={f}
                            active={activeFilter.balanceState === getFactorBalanceState(f)}
                            onClick={handleToggleBalance}
                          />
                        </td>
                        <td className="px-2 py-2.5 text-end font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                          <Money amount={f.totalAmount} rialClassName="text-[10px] text-slate-400" />
                        </td>
                        <td
                          className="px-2 py-2.5 text-end font-semibold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedFactorId(f.id);
                            setTimeout(() => {
                              document
                                .getElementById(`detail-dt-settlements-panel-${f.id}`)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            }, 60);
                          }}
                        >
                          <button
                            type="button"
                            className="inline-flex flex-col items-end rounded-md px-1 py-0.5 text-end transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            title={tr('رفتن به پرداخت‌های تسویه', 'Jump to settlement payments')}
                          >
                            <Money amount={f.paidAmount} rialClassName="text-[10px] text-emerald-600/70 dark:text-emerald-400/70" />
                            <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-400">
                              <Wallet className="h-2.5 w-2.5" />
                              {formatNumber(f.payments.length)}
                            </span>
                          </button>
                        </td>
                        <td
                          className={`px-2 py-2.5 text-end font-bold whitespace-nowrap tabular-nums ${
                            f.remainingAmount > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          <Money
                            amount={f.remainingAmount}
                            rialClassName={
                              f.remainingAmount > 0
                                ? 'text-[10px] text-red-400 dark:text-red-400/80'
                                : 'text-[10px] text-emerald-600/70 dark:text-emerald-400/70'
                            }
                          />
                          {f.overpaidAmount > 0.005 && (
                            <div className="mt-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                              +{formatPrimary(f.overpaidAmount)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <FilterableStatusPill
                            status={f.status}
                            active={activeFilter.status === f.status}
                            onClick={handleToggleStatus}
                          />
                        </td>
                        <td
                          className="px-2 py-2.5 text-end whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            {f.hasReceipt && (
                              <button
                                type="button"
                                onClick={() => onViewReceipt(f)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-teal-700 transition-colors hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-400 dark:hover:bg-teal-950/60"
                                title={tr('مشاهده عکس رسید', 'View receipt photo')}
                                aria-label={tr('مشاهده عکس رسید', 'View receipt photo')}
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditFactor(f)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                              title={tr('ویرایش فاکتور', 'Edit factor')}
                              aria-label={tr('ویرایش فاکتور', 'Edit factor')}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFactor(f)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/60"
                              title={tr('حذف فاکتور', 'Delete factor')}
                              aria-label={tr('حذف فاکتور', 'Delete factor')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={10} className="p-0">
                            <ExpandedFactorDrawer
                              factor={f}
                              isMed={isMed}
                              idPrefix="detail-dt-"
                              highlightedPaymentId={
                                expandedFactorId === f.id ? highlightedPaymentId : undefined
                              }
                              onEditFactor={onEditFactor}
                              onSaveFactorText={onSaveFactorText}
                              onViewReceipt={onViewReceipt}
                              onSavePayment={onSavePayment}
                              onDeletePayment={onDeletePayment}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Stacked Cards (<lg) */}
          <div className="mt-4 space-y-3 lg:hidden">
            {filteredFactors.map((f) => {
              const expanded = expandedFactorId === f.id;
              const hasNotes = Boolean(f.notes.trim());
              const isDup = duplicateIds.has(f.id);
              return (
                <div
                  key={f.id}
                  id={`detail-mob-factor-${f.id}`}
                  className={`overflow-hidden rounded-xl border ${
                    hasNotes
                      ? NOTED_CARD_CLASS
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="p-4">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleExpand(f.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleExpand(f.id);
                        }
                      }}
                      className="text-start"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-extrabold text-slate-900 tabular-nums dark:text-slate-50">
                              {f.factorNumber || `#${formatNumber(f.serialNumber)}`}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                              #{formatNumber(f.serialNumber)}
                            </span>
                            <FilterableStatusPill
                              status={f.status}
                              active={activeFilter.status === f.status}
                              onClick={handleToggleStatus}
                            />
                            <FilterableBalancePill
                              factor={f}
                              active={activeFilter.balanceState === getFactorBalanceState(f)}
                              onClick={handleToggleBalance}
                            />
                            {hasNotes && (
                              <HasNoteBadge
                                active={activeFilter.hasNotesOnly}
                                onClick={() =>
                                  setActiveFilter({
                                    ...activeFilter,
                                    hasNotesOnly: !activeFilter.hasNotesOnly,
                                  })
                                }
                              />
                            )}
                            {isDup && (
                              <DuplicateBadge
                                active={activeFilter.duplicatesOnly}
                                onClick={() =>
                                  setActiveFilter({
                                    ...activeFilter,
                                    duplicatesOnly: !activeFilter.duplicatesOnly,
                                  })
                                }
                              />
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <div>{formatDateShort(f.date)}</div>
                            <div>
                              {formatNumber(f.payments.length)}{' '}
                              {tr('پرداخت', f.payments.length === 1 ? 'payment' : 'payments')}
                            </div>
                          </div>
                        </div>
                        {expanded ? (
                          <ChevronUp className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                        ) : (
                          <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                        )}
                      </div>

                      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{f.items || '—'}</p>
                      {hasNotes && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300">
                          <StickyNote className="h-3.5 w-3.5 shrink-0" />
                          <span>{f.notes}</span>
                        </p>
                      )}

                      <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60 sm:grid-cols-3 sm:gap-2">
                        <div>
                          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {tr('مبلغ کل', 'Total')}
                          </div>
                          <div className="text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            <Money amount={f.totalAmount} />
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {tr('پرداخت‌شده', 'Paid')}
                          </div>
                          <div className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                            <Money amount={f.paidAmount} rialClassName="text-emerald-600/70 dark:text-emerald-400/75" />
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {tr('باقیمانده', 'Remaining')}
                          </div>
                          <div
                            className={`text-sm font-bold tabular-nums ${
                              f.remainingAmount > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            <Money
                              amount={f.remainingAmount}
                              rialClassName={
                                f.remainingAmount > 0 ? 'text-red-400 dark:text-red-400/80' : 'text-emerald-600/70 dark:text-emerald-400/75'
                              }
                            />
                            {f.overpaidAmount > 0.005 && (
                              <div className="mt-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                +{formatPrimary(f.overpaidAmount)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpand(f.id)}
                        aria-expanded={expanded}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        {expanded
                          ? tr('بستن تسویه‌ها', 'Hide Settlements')
                          : tr('تسویه‌ها', 'Settlements')}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {f.hasReceipt && (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(f)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            {tr('رسید', 'Receipt')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditFactor(f)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          aria-label={tr('ویرایش فاکتور', 'Edit factor')}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFactor(f)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 transition-colors hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/60"
                          aria-label={tr('حذف فاکتور', 'Delete factor')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expanded && (
                    <ExpandedFactorDrawer
                      factor={f}
                      isMed={isMed}
                      idPrefix="detail-mob-"
                      highlightedPaymentId={
                        expandedFactorId === f.id ? highlightedPaymentId : undefined
                      }
                      onEditFactor={onEditFactor}
                      onSaveFactorText={onSaveFactorText}
                      onViewReceipt={onViewReceipt}
                      onSavePayment={onSavePayment}
                      onDeletePayment={onDeletePayment}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
