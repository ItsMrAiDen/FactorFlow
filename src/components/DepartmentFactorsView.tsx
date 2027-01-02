import { useMemo } from 'react';
import {
  Image as ImageIcon,
  Pencil,
  Receipt,
  Search,
  StickyNote,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { CompanyComputed, DepartmentId, FactorComputed } from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { useCurrency } from '../lib/currency';
import { buildDuplicateFactorIds } from '../lib/duplicates';
import {
  clearFactorFilters,
  computeFactorFilterCounts,
  hasActiveFactorFilters,
  matchesFactorFilter,
  sortComputedFactors,
  toggleBalanceFilter,
  toggleCompanyFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from '../lib/factorFilters';
import {
  formatDateGregorian,
  formatDateJalali,
  formatDateShort,
  formatNumber,
  roundCurrency,
} from '../lib/format';
import { getDepartmentMeta, useLang } from '../lib/i18n';
import {
  CompanyTagButton,
  DepartmentTagButton,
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
import { Money } from './Money';

interface DepartmentFactorsViewProps {
  department: DepartmentId;
  companies: CompanyComputed[];
  factors: FactorComputed[];
  /** Optional store-wide factors for cross-department duplicate detection. */
  allFactors?: FactorComputed[];
  filterState: FactorFilterState;
  onFilterStateChange: (next: FactorFilterState) => void;
  onOpenFactor: (factor: FactorComputed) => void;
  onEditFactor: (factor: FactorComputed) => void;
  onDeleteFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
  onOpenCompany: (companyId: string) => void;
}

export function DepartmentFactorsView({
  department,
  companies,
  factors,
  allFactors,
  filterState,
  onFilterStateChange,
  onOpenFactor,
  onEditFactor,
  onDeleteFactor,
  onViewReceipt,
  onOpenCompany,
}: DepartmentFactorsViewProps) {
  const { lang, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const meta = getDepartmentMeta(department, lang);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of companies) map.set(c.id, c.name);
    return map;
  }, [companies]);

  const duplicateIds = useMemo(
    () => buildDuplicateFactorIds(allFactors ?? factors),
    [allFactors, factors]
  );

  const counts = useMemo(() => {
    const base =
      filterState.companyId !== 'all'
        ? factors.filter((f) => f.companyId === filterState.companyId)
        : factors;
    return computeFactorFilterCounts(base, duplicateIds);
  }, [factors, filterState.companyId, duplicateIds]);

  const filteredFactors = useMemo(() => {
    const matches = factors.filter((f) =>
      matchesFactorFilter(f, filterState, companyNameById.get(f.companyId) ?? '', duplicateIds)
    );
    return sortComputedFactors(matches, filterState.sortMode, companyNameById, lang);
  }, [factors, filterState, companyNameById, duplicateIds, lang]);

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

  const selectedCompanyName =
    filterState.companyId !== 'all' ? companyNameById.get(filterState.companyId) : undefined;

  const handleToggleCompany = (companyId: string) => {
    onFilterStateChange({
      ...filterState,
      companyId: toggleCompanyFilter(filterState.companyId, companyId),
    });
  };

  const handleToggleStatus = (status: FactorComputed['status']) => {
    onFilterStateChange({
      ...filterState,
      status: toggleStatusFilter(filterState.status, status),
    });
  };

  const handleToggleBalance = (balanceState: FactorFilterState['balanceState']) => {
    if (balanceState === 'all') return;
    onFilterStateChange({
      ...filterState,
      balanceState: toggleBalanceFilter(filterState.balanceState, balanceState),
    });
  };

  const handleSort = (sortMode: FactorFilterState['sortMode']) => {
    onFilterStateChange({ ...filterState, sortMode });
  };

  return (
    <div className="mt-4 space-y-3">
      {/* Search + Sort Row */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <label htmlFor={`dept-factors-search-${department}`} className="sr-only">
              {tr('جستجوی فاکتور، شرکت یا کالا', 'Search factor, company, or item')}
            </label>
            <input
              id={`dept-factors-search-${department}`}
              type="search"
              value={filterState.search}
              onChange={(e) => onFilterStateChange({ ...filterState, search: e.target.value })}
              placeholder={tr(
                'جستجوی شماره فاکتور، سریال، شرکت یا نام کالا...',
                'Search invoice #, serial #, company, or items...'
              )}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
            />
          </div>

          <FactorSortSelect
            id={`dept-factors-sort-${department}`}
            value={filterState.sortMode}
            includeCompany
            onChange={handleSort}
          />
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'روی سرستون‌ها برای مرتب‌سازی و روی برچسب‌ها برای فیلتر کلیک کنید.',
            'Click column headers to sort or any badge to filter.'
          )}
        </p>
      </div>

      {/* Filter Toolbar */}
      <FactorFilterBar
        state={filterState}
        counts={counts}
        filteredCount={filteredFactors.length}
        totalCount={factors.length}
        filteredTotals={filteredTotals}
        selectedCompanyName={selectedCompanyName}
        department={department}
        showAdvancedFilters
        onChange={onFilterStateChange}
        onOpenCompany={onOpenCompany}
      />

      {/* Empty State */}
      {filteredFactors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Receipt className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {factors.length === 0
              ? tr(
                  `هنوز فاکتوری در بخش ${meta.shortName} ثبت نشده است`,
                  `No factors recorded in ${meta.shortName} yet`
                )
              : tr('فاکتوری با این فیلترها پیدا نشد', 'No matching factors found')}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {factors.length === 0
              ? tr(
                  'از دکمه‌های ثبت سریع بالا استفاده کنید یا وارد صفحه یک شرکت شوید و فاکتور اضافه کنید.',
                  'Use quick AI entry above or open a company to record your first factor.'
                )
              : tr(
                  'عبارت جستجو یا فیلترهای وضعیت، جهت و شرکت را تغییر دهید.',
                  'Try adjusting your search or clearing the active status, direction, or company filters.'
                )}
          </p>
          {factors.length > 0 && hasActiveFactorFilters(filterState) && (
            <button
              type="button"
              onClick={() => onFilterStateChange(clearFactorFilters(filterState))}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {tr('پاک‌کردن همه فیلترها', 'Clear All Filters')}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Compact Non-Clipping Desktop Table (lg+) */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/70">
                  <SortableTh column="date" sortMode={filterState.sortMode} onSort={handleSort}>
                    {tr('تاریخ', 'Date')}
                  </SortableTh>
                  <SortableTh column="factorNumber" sortMode={filterState.sortMode} onSort={handleSort}>
                    {tr('شماره فاکتور / ثبت', 'Invoice #')}
                  </SortableTh>
                  <SortableTh column="company" sortMode={filterState.sortMode} onSort={handleSort}>
                    {tr('شرکت / شخص', 'Company')}
                  </SortableTh>
                  <th className="px-2 py-2.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {tr('اقلام / یادداشت', 'Items / Note')}
                  </th>
                  <SortableTh column="direction" sortMode={filterState.sortMode} onSort={handleSort}>
                    {tr('جهت', 'Dir')}
                  </SortableTh>
                  <SortableTh column="total" sortMode={filterState.sortMode} onSort={handleSort} className="text-end">
                    {tr('مبلغ کل', 'Total')}
                  </SortableTh>
                  <SortableTh column="paid" sortMode={filterState.sortMode} onSort={handleSort} className="text-end">
                    {tr('پرداختی', 'Paid')}
                  </SortableTh>
                  <SortableTh column="remaining" sortMode={filterState.sortMode} onSort={handleSort} className="text-end">
                    {tr('باقیمانده', 'Remaining')}
                  </SortableTh>
                  <SortableTh column="status" sortMode={filterState.sortMode} onSort={handleSort}>
                    {tr('وضعیت', 'Status')}
                  </SortableTh>
                  <th className="px-2 py-2.5 text-end text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {tr('عملیات', 'Actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredFactors.map((f) => {
                  const companyName = companyNameById.get(f.companyId) ?? tr('نامشخص', 'Unknown');
                  const hasNotes = Boolean(f.notes.trim());
                  const isDup = duplicateIds.has(f.id);
                  return (
                    <tr
                      key={f.id}
                      id={`dept-dt-factor-${f.id}`}
                      onClick={() => onOpenFactor(f)}
                      className={`cursor-pointer transition-colors ${
                        hasNotes
                          ? NOTED_ROW_CLASS
                          : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                      }`}
                    >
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
                              active={filterState.duplicatesOnly}
                              onClick={() =>
                                onFilterStateChange({
                                  ...filterState,
                                  duplicatesOnly: !filterState.duplicatesOnly,
                                })
                              }
                            />
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                          {tr('ترتیب ثبت:', 'Entry')} #{formatNumber(f.serialNumber)}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <CompanyTagButton
                          companyId={f.companyId}
                          companyName={companyName}
                          department={department}
                          active={filterState.companyId === f.companyId}
                          onClick={handleToggleCompany}
                        />
                      </td>
                      <td className="max-w-[165px] px-2 py-2.5 text-[11px] text-slate-700 dark:text-slate-200">
                        <div className="line-clamp-2">{f.items || '—'}</div>
                        {hasNotes && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <HasNoteBadge
                              active={filterState.hasNotesOnly}
                              notePreview={f.notes}
                              onClick={() =>
                                onFilterStateChange({
                                  ...filterState,
                                  hasNotesOnly: !filterState.hasNotesOnly,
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
                          active={filterState.balanceState === getFactorBalanceState(f)}
                          onClick={handleToggleBalance}
                        />
                      </td>
                      <td className="px-2 py-2.5 text-end font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                        <Money amount={f.totalAmount} rialClassName="text-[10px] text-slate-400" />
                      </td>
                      <td className="px-2 py-2.5 text-end font-semibold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400">
                        <Money
                          amount={f.paidAmount}
                          rialClassName="text-[10px] text-emerald-600/70 dark:text-emerald-400/70"
                        />
                        <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-400">
                          <Wallet className="h-2.5 w-2.5" />
                          {formatNumber(f.payments.length)}
                        </div>
                      </td>
                      <td
                        className={`px-2 py-2.5 text-end font-bold whitespace-nowrap tabular-nums ${
                          f.remainingAmount > 0
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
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
                          active={filterState.status === f.status}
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
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Stacked Cards (<lg) */}
          <div className="space-y-3 lg:hidden">
            {filteredFactors.map((f) => {
              const companyName = companyNameById.get(f.companyId) ?? tr('نامشخص', 'Unknown');
              const hasNotes = Boolean(f.notes.trim());
              const isDup = duplicateIds.has(f.id);
              return (
                <article
                  key={f.id}
                  id={`dept-mob-factor-${f.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenFactor(f)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenFactor(f);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    hasNotes
                      ? NOTED_CARD_CLASS
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold text-slate-900 tabular-nums dark:text-slate-50">
                      {f.factorNumber || `#${formatNumber(f.serialNumber)}`}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      #{formatNumber(f.serialNumber)}
                    </span>
                    <DepartmentTagButton department={f.department} />
                    <FilterableStatusPill
                      status={f.status}
                      active={filterState.status === f.status}
                      onClick={handleToggleStatus}
                    />
                    <FilterableBalancePill
                      factor={f}
                      active={filterState.balanceState === getFactorBalanceState(f)}
                      onClick={handleToggleBalance}
                    />
                    {hasNotes && (
                      <HasNoteBadge
                        active={filterState.hasNotesOnly}
                        onClick={() =>
                          onFilterStateChange({
                            ...filterState,
                            hasNotesOnly: !filterState.hasNotesOnly,
                          })
                        }
                      />
                    )}
                    {isDup && (
                      <DuplicateBadge
                        active={filterState.duplicatesOnly}
                        onClick={() =>
                          onFilterStateChange({
                            ...filterState,
                            duplicatesOnly: !filterState.duplicatesOnly,
                          })
                        }
                      />
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <CompanyTagButton
                      companyId={f.companyId}
                      companyName={companyName}
                      department={department}
                      active={filterState.companyId === f.companyId}
                      onClick={handleToggleCompany}
                    />
                    <span>{formatDateShort(f.date)}</span>
                    <span>
                      · {formatNumber(f.payments.length)}{' '}
                      {tr('پرداخت', f.payments.length === 1 ? 'payment' : 'payments')}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{f.items || '—'}</p>
                  {hasNotes && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300">
                      <StickyNote className="h-3 w-3 shrink-0" />
                      <span className="line-clamp-2">{f.notes}</span>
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
                        <Money
                          amount={f.paidAmount}
                          rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {tr('باقیمانده', 'Remaining')}
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          f.remainingAmount > 0
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        <Money
                          amount={f.remainingAmount}
                          rialClassName={
                            f.remainingAmount > 0
                              ? 'text-red-400 dark:text-red-400/80'
                              : 'text-emerald-600/70 dark:text-emerald-400/75'
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    className="mt-3 flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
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
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
