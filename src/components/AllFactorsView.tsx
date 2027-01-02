import { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Image as ImageIcon,
  Pencil,
  Receipt,
  Search,
  StickyNote,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  CompanyComputed,
  DepartmentId,
  FactorComputed,
} from '../types';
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
  toggleDepartmentFilter,
  toggleStatusFilter,
  type FactorFilterState,
} from '../lib/factorFilters';
import {
  csvEscape,
  downloadTextFile,
  formatDateGregorian,
  formatDateJalali,
  formatDateShort,
  formatNumber,
  roundCurrency,
  todayISO,
} from '../lib/format';
import {
  getBalanceStateLabel,
  getDepartmentMeta,
  getPaymentMethodLabel,
  getStatusLabel,
  useLang,
} from '../lib/i18n';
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

interface AllFactorsViewProps {
  companies: CompanyComputed[];
  factors: FactorComputed[];
  filterState: FactorFilterState;
  onFilterStateChange: (next: FactorFilterState) => void;
  onBack: () => void;
  onOpenFactor: (factor: FactorComputed) => void;
  onEditFactor: (factor: FactorComputed) => void;
  onDeleteFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
  onOpenCompany: (department: DepartmentId, companyId: string) => void;
}

/**
 * TomanFlow-style global "All Factors" explorer spanning both Medicine and Cosmetics.
 * Includes full multi-dimensional filters, natural invoice-number sorting by default,
 * clickable column headers, duplicate detection, red noted-factor highlighting, and CSV export.
 */
export function AllFactorsView({
  companies,
  factors,
  filterState,
  onFilterStateChange,
  onBack,
  onOpenFactor,
  onEditFactor,
  onDeleteFactor,
  onViewReceipt,
  onOpenCompany,
}: AllFactorsViewProps) {
  const { lang, isFa, tr } = useLang();
  const { formatPrimary } = useCurrency();
  const BackArrow = isFa ? ArrowRight : ArrowLeft;

  const companyById = useMemo(() => {
    const map = new Map<string, CompanyComputed>();
    for (const c of companies) map.set(c.id, c);
    return map;
  }, [companies]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of companies) map.set(c.id, c.name);
    return map;
  }, [companies]);

  const duplicateIds = useMemo(() => buildDuplicateFactorIds(factors), [factors]);

  const counts = useMemo(() => {
    const scoped =
      filterState.department !== 'all'
        ? factors.filter((f) => f.department === filterState.department)
        : factors;
    const deptCounts = computeFactorFilterCounts(scoped, duplicateIds);
    // Keep global department pill counts accurate even while filtered to one dept.
    const allCounts = computeFactorFilterCounts(factors, duplicateIds);
    return {
      ...deptCounts,
      medicine: allCounts.medicine,
      cosmetics: allCounts.cosmetics,
    };
  }, [factors, filterState.department, duplicateIds]);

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

  const selectedCompany =
    filterState.companyId !== 'all' ? companyById.get(filterState.companyId) : undefined;

  const handleToggleDepartment = (dept: DepartmentId) => {
    onFilterStateChange({
      ...filterState,
      department: toggleDepartmentFilter(filterState.department, dept),
    });
  };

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

  const handleExportCsv = () => {
    const headers = [
      'Department',
      'Company',
      'Invoice Number',
      'Entry Serial #',
      'Date (ISO)',
      'Date (Jalali)',
      'Items',
      'Direction',
      'Total (Toman)',
      'Paid (Toman)',
      'Remaining (Toman)',
      'Status',
      'Payment Methods',
      'Notes',
    ];
    const rows = filteredFactors.map((f) => {
      const methods = Array.from(new Set(f.payments.map((p) => getPaymentMethodLabel(p.method, lang)))).join(' | ');
      return [
        getDepartmentMeta(f.department, lang).shortName,
        companyNameById.get(f.companyId) ?? '',
        f.factorNumber,
        f.serialNumber,
        f.date,
        formatDateJalali(f.date),
        f.items,
        getBalanceStateLabel(getFactorBalanceState(f), lang),
        Math.round(f.totalAmount),
        Math.round(f.paidAmount),
        Math.round(f.remainingAmount),
        getStatusLabel(f.status, lang),
        methods,
        f.notes,
      ]
        .map(csvEscape)
        .join(',');
    });
    const csv = `\uFEFF${headers.map(csvEscape).join(',')}\n${rows.join('\n')}`;
    downloadTextFile(`factorflow-all-factors-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const companyOptions = useMemo(
    () =>
      companies
        .filter((c) => filterState.department === 'all' || c.department === filterState.department)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, lang === 'en' ? 'en' : 'fa')),
    [companies, filterState.department, lang]
  );

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-5 sm:py-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت', 'Back')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
                {tr('همه فاکتورها', 'All Factors')}
              </h1>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                {formatNumber(factors.length)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {tr(
                'نمای یکپارچه همه فاکتورهای دارو و آرایشی‌بهداشتی با فیلتر پیشرفته، مرتب‌سازی شماره فاکتور و شناسایی موارد تکراری.',
                'Unified view across Medicine and Cosmetics with multi-filter search, invoice-number sorting, and duplicate detection.'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredFactors.length === 0}
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          <span>{tr('خروجی اکسل (CSV)', 'Export CSV')}</span>
        </button>
      </div>

      {/* Live Totals Strip */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {tr('جمع فاکتورهای نمایش‌داده‌شده', 'Filtered Total')}
          </div>
          <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
            <Money amount={filteredTotals.totalBilled} />
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {tr('پرداخت‌شده', 'Paid')}
          </div>
          <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            <Money
              amount={filteredTotals.totalPaid}
              rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
            />
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {tr('باقیمانده', 'Remaining')}
          </div>
          <div
            className={`mt-0.5 text-lg font-bold tabular-nums ${
              filteredTotals.totalRemaining > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            <Money
              amount={filteredTotals.totalRemaining}
              rialClassName={
                filteredTotals.totalRemaining > 0
                  ? 'text-red-400 dark:text-red-400/80'
                  : 'text-emerald-600/70 dark:text-emerald-400/75'
              }
            />
          </div>
        </div>
      </div>

      {/* Search + Company Select + Sort Row */}
      <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              id="all-factors-search"
              type="search"
              value={filterState.search}
              onChange={(e) => onFilterStateChange({ ...filterState, search: e.target.value })}
              placeholder={tr(
                'جستجوی شماره فاکتور، سریال، شرکت، کالا یا یادداشت...',
                'Search invoice #, serial #, company, items, or notes...'
              )}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
            />
          </div>

          <select
            aria-label={tr('فیلتر شرکت', 'Filter by company')}
            value={filterState.companyId}
            onChange={(e) => onFilterStateChange({ ...filterState, companyId: e.target.value })}
            className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">{tr('همه شرکت‌ها', 'All Companies')}</option>
            {companyOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({getDepartmentMeta(c.department, lang).shortName})
              </option>
            ))}
          </select>

          <FactorSortSelect
            id="all-factors-sort"
            value={filterState.sortMode}
            includeCompany
            onChange={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}
          />
        </div>
      </div>

      {/* Full Multi-Filter Bar */}
      <div className="mt-3">
        <FactorFilterBar
          state={filterState}
          counts={counts}
          filteredCount={filteredFactors.length}
          totalCount={factors.length}
          filteredTotals={filteredTotals}
          selectedCompanyName={selectedCompany?.name}
          department={selectedCompany?.department}
          showDepartmentFilter
          showAdvancedFilters
          onChange={onFilterStateChange}
          onOpenCompany={
            selectedCompany ? (cid) => onOpenCompany(selectedCompany.department, cid) : undefined
          }
        />
      </div>

      {/* Empty State */}
      {filteredFactors.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Receipt className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {factors.length === 0
              ? tr('هنوز هیچ فاکتوری ثبت نشده است', 'No factors recorded yet')
              : tr('فاکتوری با این فیلترها پیدا نشد', 'No matching factors found')}
          </h2>
          {factors.length > 0 && hasActiveFactorFilters(filterState) && (
            <button
              type="button"
              onClick={() => onFilterStateChange(clearFactorFilters(filterState))}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {tr('پاک‌کردن همه فیلترها', 'Clear All Filters')}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Compact Non-Clipping Desktop Table */}
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/70">
                  <SortableTh column="date" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}>
                    {tr('تاریخ', 'Date')}
                  </SortableTh>
                  <SortableTh column="factorNumber" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}>
                    {tr('شماره فاکتور / ثبت', 'Invoice #')}
                  </SortableTh>
                  <SortableTh column="company" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}>
                    {tr('بخش / شرکت', 'Dept / Company')}
                  </SortableTh>
                  <th className="px-2 py-2.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {tr('اقلام / یادداشت', 'Items / Note')}
                  </th>
                  <SortableTh column="direction" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}>
                    {tr('جهت', 'Dir')}
                  </SortableTh>
                  <SortableTh column="total" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })} className="text-end">
                    {tr('مبلغ کل', 'Total')}
                  </SortableTh>
                  <SortableTh column="paid" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })} className="text-end">
                    {tr('پرداختی', 'Paid')}
                  </SortableTh>
                  <SortableTh column="remaining" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })} className="text-end">
                    {tr('باقیمانده', 'Remaining')}
                  </SortableTh>
                  <SortableTh column="status" sortMode={filterState.sortMode} onSort={(sortMode) => onFilterStateChange({ ...filterState, sortMode })}>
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
                      id={`all-dt-factor-${f.id}`}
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
                        <div className="flex flex-col items-start gap-1">
                          <DepartmentTagButton
                            department={f.department}
                            active={filterState.department === f.department}
                            onClick={handleToggleDepartment}
                          />
                          <CompanyTagButton
                            companyId={f.companyId}
                            companyName={companyName}
                            department={f.department}
                            active={filterState.companyId === f.companyId}
                            onClick={handleToggleCompany}
                          />
                        </div>
                      </td>
                      <td className="max-w-[175px] px-2 py-2.5 text-[11px] text-slate-700 dark:text-slate-200">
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
                        <Money amount={f.paidAmount} rialClassName="text-[10px] text-emerald-600/70 dark:text-emerald-400/70" />
                        <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] text-teal-700 dark:text-teal-400">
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
                              ? 'text-[10px] text-red-400'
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-teal-700 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-400"
                              title={tr('مشاهده عکس رسید', 'View receipt photo')}
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditFactor(f)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            title={tr('ویرایش فاکتور', 'Edit factor')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFactor(f)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
                            title={tr('حذف فاکتور', 'Delete factor')}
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

          {/* Mobile / Tablet Stacked Cards */}
          <div className="mt-4 space-y-3 lg:hidden">
            {filteredFactors.map((f) => {
              const companyName = companyNameById.get(f.companyId) ?? tr('نامشخص', 'Unknown');
              const hasNotes = Boolean(f.notes.trim());
              const isDup = duplicateIds.has(f.id);
              return (
                <article
                  key={f.id}
                  id={`all-mob-factor-${f.id}`}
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
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold text-slate-900 tabular-nums dark:text-slate-50">
                      {f.factorNumber || `#${formatNumber(f.serialNumber)}`}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      #{formatNumber(f.serialNumber)}
                    </span>
                    <DepartmentTagButton
                      department={f.department}
                      active={filterState.department === f.department}
                      onClick={handleToggleDepartment}
                    />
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
                      department={f.department}
                      active={filterState.companyId === f.companyId}
                      onClick={handleToggleCompany}
                    />
                    <span>{formatDateShort(f.date)}</span>
                    <span>
                      · {formatNumber(f.payments.length)} {tr('پرداخت', 'paid')}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{f.items || '—'}</p>
                  {hasNotes && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300">
                      <StickyNote className="h-3.5 w-3.5 shrink-0" />
                      <span className="line-clamp-2">{f.notes}</span>
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-lg bg-slate-50/90 p-2.5 dark:bg-slate-800/60 sm:grid-cols-3">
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
                          rialClassName={f.remainingAmount > 0 ? 'text-red-400' : 'text-emerald-600/70'}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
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
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFactor(f)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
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
