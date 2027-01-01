import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  FileText,
  Pencil,
  Phone,
  Pill,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  COMPANY_ROLE_LABELS,
  type CompanyComputed,
  type DepartmentId,
  type DepartmentSummary,
  type FactorComputed,
  type FactorStatus,
  type QuickImportMode,
} from '../types';
import type { FactorFilterState } from '../lib/factorFilters';
import { formatNumber, formatPercent } from '../lib/format';
import { getCompanyRoleLabel, getDepartmentMeta, getStatusLabel, useLang } from '../lib/i18n';
import { DepartmentFactorsView } from './DepartmentFactorsView';
import { Money } from './Money';

interface CompanyDirectoryProps {
  department: DepartmentId;
  summary: DepartmentSummary;
  companies: CompanyComputed[];
  factors: FactorComputed[];
  activeTab: 'companies' | 'factors';
  factorFilters: FactorFilterState;
  onTabChange: (tab: 'companies' | 'factors') => void;
  onFactorFiltersChange: (next: FactorFilterState) => void;
  onBack: () => void;
  onOpenStats: () => void;
  onSelectCompany: (companyId: string) => void;
  onAddCompany: () => void;
  onEditCompany: (company: CompanyComputed) => void;
  onDeleteCompany: (company: CompanyComputed) => void;
  onOpenFactor: (factor: FactorComputed) => void;
  onEditFactor: (factor: FactorComputed) => void;
  onDeleteFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
  /** Opens the AI quick-import dialog for a factor photo or pasted text. */
  onQuickImport: (mode: QuickImportMode) => void;
}

type FilterTab = 'all' | FactorStatus;

export function CompanyDirectory({
  department,
  summary,
  companies,
  factors,
  activeTab,
  factorFilters,
  onTabChange,
  onFactorFiltersChange,
  onBack,
  onOpenStats,
  onSelectCompany,
  onAddCompany,
  onEditCompany,
  onDeleteCompany,
  onOpenFactor,
  onEditFactor,
  onDeleteFactor,
  onViewReceipt,
  onQuickImport,
}: CompanyDirectoryProps) {
  const { lang, isFa, tr } = useLang();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  const isMed = department === 'medicine';
  const meta = getDepartmentMeta(department, lang);
  const Icon = isMed ? Pill : Sparkles;
  const BackArrow = isFa ? ArrowRight : ArrowLeft;
  const RowChevron = isFa ? ChevronLeft : ChevronRight;

  const counts = useMemo(() => {
    const unpaid = companies.filter((c) => c.status === 'unpaid').length;
    const partial = companies.filter((c) => c.status === 'partial').length;
    const settled = companies.filter((c) => c.status === 'settled').length;
    return { all: companies.length, unpaid, partial, settled };
  }, [companies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        COMPANY_ROLE_LABELS[c.role].includes(q) ||
        getCompanyRoleLabel(c.role, 'en').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
      );
    });
  }, [companies, filter, search]);

  const paidPct =
    summary.totalBilled > 0
      ? Math.min(100, Math.round((summary.totalPaid / summary.totalBilled) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
      {/* Top Heading Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت به بخش‌ها', 'Back to departments')}
            title={tr('بازگشت به بخش‌ها', 'Back to departments')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white ${
                isMed ? 'bg-teal-700' : 'bg-rose-600'
              }`}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 sm:text-2xl">{meta.name}</h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {formatNumber(summary.companyCount)}{' '}
                {tr('شرکت', summary.companyCount === 1 ? 'company' : 'companies')} ·{' '}
                {formatNumber(summary.factorCount)}{' '}
                {tr('فاکتور', summary.factorCount === 1 ? 'factor' : 'factors')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onOpenStats}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
              isMed
                ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60'
                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60'
            }`}
          >
            <ChartColumn className="h-4 w-4" />
            <span>{tr('آمار بخش', 'Department Analytics')}</span>
          </button>
          <button
            type="button"
            onClick={onAddCompany}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
              isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>{tr('افزودن شرکت / شخص', 'Add Company / Contact')}</span>
          </button>
        </div>
      </div>

      {/* Department Summary Card */}
      <section
        aria-label={tr('خلاصه مالی بخش', 'Department financial summary')}
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('مجموع فاکتورها', 'Total Billed')}
            </div>
            <div className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              <Money amount={summary.totalBilled} />
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('مجموع پرداختی', 'Total Paid')}
            </div>
            <div className="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
              <Money amount={summary.totalPaid} rialClassName="text-emerald-700/75 dark:text-emerald-400/75" />
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {tr('مجموع باقیمانده', 'Total Remaining')}
            </div>
            <div
              className={`mt-0.5 text-xl font-bold tabular-nums ${
                summary.totalRemaining > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <Money
                amount={summary.totalRemaining}
                rialClassName={summary.totalRemaining > 0 ? 'text-red-600/80 dark:text-red-400/80' : 'text-emerald-700/75 dark:text-emerald-400/75'}
              />
            </div>
          </div>
        </div>
        <div className="mt-3.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${isMed ? 'bg-teal-600' : 'bg-rose-600'}`}
              style={{ width: `${paidPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>{tr('پیشرفت تسویه بخش', 'Department Settlement Progress')}</span>
            <span className="font-semibold tabular-nums">
              {formatPercent(paidPct)} {tr('پرداخت‌شده', 'paid')}
            </span>
          </div>
        </div>
      </section>

      {/* Quick AI import bar */}
      <section
        aria-label={tr('ثبت سریع فاکتور با هوش مصنوعی', 'Quick AI invoice entry')}
        className={`mt-4 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          isMed ? 'border-teal-200 bg-teal-50/60 dark:border-teal-900/70 dark:bg-teal-950/35' : 'border-rose-200 bg-rose-50/60 dark:border-rose-900/70 dark:bg-rose-950/35'
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${
              isMed ? 'bg-teal-700' : 'bg-rose-600'
            }`}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {tr(
                'ثبت سریع فاکتور با هوش مصنوعی — عکس یا متن',
                'Quick AI Factor Entry — Photo or Text'
              )}
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {tr(
                'عکس یا متن فاکتور را بدهید تا بخش، تأمین‌کننده، تاریخ، مبلغ و اقلام به‌طور خودکار استخراج شوند.',
                'Provide a photo or pasted text and FactorFlow will automatically extract department, supplier, date, amount, and items.'
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            id="quick-photo-entry-btn"
            onClick={() => onQuickImport('photo')}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Camera className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span>{tr('اسکن عکس فاکتور', 'Scan Factor Photo')}</span>
          </button>
          <button
            type="button"
            id="quick-text-entry-btn"
            onClick={() => onQuickImport('text')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
              isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{tr('ورود متن فاکتور', 'Import Factor Text')}</span>
          </button>
        </div>
      </section>

      {/* Section Switcher: Companies vs All Factors */}
      <div
        role="tablist"
        aria-label={tr('نمای بخش', 'Department view')}
        className="mt-5 flex w-full rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:w-fit"
      >
        <button
          type="button"
          id={`dept-tab-companies-${department}`}
          role="tab"
          aria-selected={activeTab === 'companies'}
          onClick={() => onTabChange('companies')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:flex-none sm:text-sm ${
            activeTab === 'companies'
              ? isMed
                ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-600'
                : 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>{tr('شرکت‌ها و اشخاص', 'Companies & People')}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
              activeTab === 'companies'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {formatNumber(companies.length)}
          </span>
        </button>

        <button
          type="button"
          id={`dept-tab-factors-${department}`}
          role="tab"
          aria-selected={activeTab === 'factors'}
          onClick={() => onTabChange('factors')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:flex-none sm:text-sm ${
            activeTab === 'factors'
              ? isMed
                ? 'bg-teal-700 text-white shadow-xs dark:bg-teal-600'
                : 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <Receipt className="h-4 w-4" />
          <span>{tr('همه فاکتورها', 'All Factors')}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
              activeTab === 'factors'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {formatNumber(factors.length)}
          </span>
        </button>
      </div>

      {activeTab === 'factors' ? (
        <DepartmentFactorsView
          department={department}
          companies={companies}
          factors={factors}
          filterState={factorFilters}
          onFilterStateChange={onFactorFiltersChange}
          onOpenFactor={onOpenFactor}
          onEditFactor={onEditFactor}
          onDeleteFactor={onDeleteFactor}
          onViewReceipt={onViewReceipt}
          onOpenCompany={onSelectCompany}
        />
      ) : (
        <>
      {/* Search & Filter Tabs */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <label htmlFor="directory-search" className="sr-only">
            {tr('جستجوی شرکت، نقش یا تلفن', 'Search company, role, or phone')}
          </label>
          <input
            id="directory-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('جستجوی شرکت، نقش، تلفن...', 'Search company, role, phone...')}
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 ps-9 pe-3 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
          />
        </div>

        <div
          role="tablist"
          aria-label={tr('فیلتر وضعیت تسویه شرکت‌ها', 'Filter companies by settlement status')}
          className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          {(
            [
              { id: 'all', label: `${tr('همه', 'All')} (${formatNumber(counts.all)})` },
              {
                id: 'unpaid',
                label: `${getStatusLabel('unpaid', lang)} (${formatNumber(counts.unpaid)})`,
              },
              {
                id: 'partial',
                label: `${getStatusLabel('partial', lang)} (${formatNumber(counts.partial)})`,
              },
              {
                id: 'settled',
                label: `${getStatusLabel('settled', lang)} (${formatNumber(counts.settled)})`,
              },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap sm:flex-none ${
                  active ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Companies List */}
      {filtered.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Building2 className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {companies.length === 0
              ? tr(
                  `هنوز شرکتی در بخش ${meta.shortName} ثبت نشده است`,
                  `No companies added in ${meta.shortName} yet`
                )
              : tr('شرکتی با این مشخصات پیدا نشد', 'No matching companies found')}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {companies.length === 0
              ? tr(
                  'اولین تأمین‌کننده، عمده‌فروش یا نماینده فروش خود را اضافه کنید تا ثبت فاکتورها را شروع کنید.',
                  'Add your first supplier, wholesaler, or sales rep to start tracking invoices.'
                )
              : tr(
                  'عبارت جستجو را تغییر دهید یا یکی از تب‌های فیلتر را انتخاب کنید.',
                  'Try adjusting your search query or filter tab.'
                )}
          </p>
          {companies.length === 0 && (
            <button
              type="button"
              onClick={onAddCompany}
              className={`mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
                isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
              }`}
            >
              <Plus className="h-4 w-4" />
              {tr('افزودن اولین شرکت', 'Add First Company')}
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((company) => {
            const badge =
              company.status === 'settled'
                ? {
                    label: getStatusLabel('settled', lang),
                    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
                  }
                : company.status === 'partial'
                  ? {
                      label: getStatusLabel('partial', lang),
                      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
                    }
                  : company.status === 'unpaid'
                    ? {
                        label: getStatusLabel('unpaid', lang),
                        cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
                      }
                    : {
                        label: getStatusLabel('empty', lang),
                        cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                      };

            return (
              <article
                key={company.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCompany(company.id)}
                    className="group min-w-0 flex-1 text-start"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-400">
                        {company.name}
                      </h2>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {getCompanyRoleLabel(company.role, lang)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {company.phone && (
                        <span className="inline-flex items-center gap-1" dir="ltr">
                          <Phone className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                          {company.phone}
                        </span>
                      )}
                      <span>
                        {formatNumber(company.factorCount)}{' '}
                        {tr('فاکتور', company.factorCount === 1 ? 'factor' : 'factors')}
                      </span>
                    </div>
                    {company.notes && (
                      <p className="mt-1.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{company.notes}</p>
                    )}
                  </button>

                  {company.status === 'empty' ? (
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-pressed={filter === company.status}
                      title={
                        filter === company.status
                          ? tr('حذف فیلتر وضعیت', 'Clear status filter')
                          : tr(`نمایش فقط شرکت‌های «${badge.label}»`, `Show only "${badge.label}" companies`)
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        const st = company.status;
                        if (st === 'empty') return;
                        setFilter((prev) => (prev === st ? 'all' : st));
                      }}
                      className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-all hover:brightness-95 dark:hover:brightness-110 ${badge.cls} ${
                        filter === company.status
                          ? 'ring-2 ring-slate-500/60 ring-offset-1 dark:ring-slate-300/70 dark:ring-offset-slate-900'
                          : ''
                      }`}
                    >
                      {badge.label}
                    </button>
                  )}
                </div>

                {/* Totals row */}
                <button
                  type="button"
                  onClick={() => onSelectCompany(company.id)}
                  className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-start transition-colors hover:bg-slate-100/75 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 lg:grid-cols-3"
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tr('مجموع', 'Total')}
                    </div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      <Money amount={company.totalBilled} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tr('پرداختی', 'Paid')}
                    </div>
                    <div className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      <Money amount={company.totalPaid} rialClassName="text-emerald-700/75 dark:text-emerald-400/75" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tr('باقیمانده', 'Remaining')}
                    </div>
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        company.totalRemaining > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      <Money
                        amount={company.totalRemaining}
                        rialClassName={
                          company.totalRemaining > 0 ? 'text-red-600/80 dark:text-red-400/80' : 'text-emerald-700/75 dark:text-emerald-400/75'
                        }
                      />
                    </div>
                  </div>
                </button>

                {/* Actions row */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditCompany(company)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{tr('ویرایش', 'Edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCompany(company)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{tr('حذف', 'Delete')}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCompany(company.id)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                      isMed
                        ? 'bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60'
                        : 'bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60'
                    }`}
                  >
                    <span>{tr('مشاهده فاکتورها', 'View Factors')}</span>
                    <RowChevron className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
