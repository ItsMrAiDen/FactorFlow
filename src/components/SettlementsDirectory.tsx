import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  PAYMENT_METHODS,
  type Company,
  type DepartmentId,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import {
  formatDateGregorian,
  formatDateJalali,
  formatDateShort,
  formatNumber,
  formatToman,
  normalizeDigits,
  roundCurrency,
} from '../lib/format';
import { getDepartmentMeta, getPaymentMethodLabel, useLang } from '../lib/i18n';
import { CompanyTagButton } from './FactorFilterBar';
import { Money } from './Money';
import { PAYMENT_METHOD_STYLES } from './charts';

type SettlementSortMode =
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'serial_desc'
  | 'serial_asc'
  | 'company_asc';

interface SettlementsDirectoryProps {
  companies: Company[];
  factors: FactorComputed[];
  payments: Payment[];
  initialDepartment?: DepartmentId | 'all';
  onBack: () => void;
  onAddSettlement: (dept?: DepartmentId | 'all') => void;
  onEditSettlement: (payment: Payment) => void;
  onDeleteSettlement: (payment: Payment) => void;
  onOpenFactor: (factorId: string, paymentId: string) => void;
  onOpenCompany: (department: DepartmentId, companyId: string) => void;
}

export function SettlementsDirectory({
  companies,
  factors,
  payments,
  initialDepartment = 'all',
  onBack,
  onAddSettlement,
  onEditSettlement,
  onDeleteSettlement,
  onOpenFactor,
  onOpenCompany,
}: SettlementsDirectoryProps) {
  const { lang, isFa, tr } = useLang();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'all'>(initialDepartment);
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | 'all'>('all');
  const [companyFilter, setCompanyFilter] = useState<string | 'all'>('all');
  const [sortMode, setSortMode] = useState<SettlementSortMode>('date_desc');

  const BackArrow = isFa ? ArrowRight : ArrowLeft;
  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;

  const companyById = useMemo(() => {
    const map = new Map<string, Company>();
    for (const c of companies) map.set(c.id, c);
    return map;
  }, [companies]);

  const factorById = useMemo(() => {
    const map = new Map<string, FactorComputed>();
    for (const f of factors) map.set(f.id, f);
    return map;
  }, [factors]);

  const totals = useMemo(() => {
    let all = 0;
    let med = 0;
    let cos = 0;
    for (const p of payments) {
      all += p.amount;
      if (p.department === 'medicine') med += p.amount;
      else cos += p.amount;
    }
    return {
      all: roundCurrency(all),
      med: roundCurrency(med),
      cos: roundCurrency(cos),
    };
  }, [payments]);

  const counts = useMemo(() => {
    const methodCounts: Record<PaymentMethod, number> = {
      Cash: 0,
      'Bank Transfer': 0,
      Card: 0,
      Check: 0,
      Other: 0,
    };
    let med = 0;
    let cos = 0;
    for (const p of payments) {
      if (p.department === 'medicine') med += 1;
      else cos += 1;
      if (deptFilter === 'all' || p.department === deptFilter) {
        methodCounts[p.method] += 1;
      }
    }
    return { all: payments.length, med, cos, methodCounts };
  }, [payments, deptFilter]);

  const filtered = useMemo(() => {
    const q = normalizeDigits(search.trim()).toLowerCase();
    const serialQuery = /^(?:#|تسویه|پرداخت|settlement|settle)?\s*(\d+)$/i.exec(q);
    const locale = lang === 'en' ? 'en' : 'fa';

    return payments
      .filter((p) => {
        if (deptFilter !== 'all' && p.department !== deptFilter) return false;
        if (methodFilter !== 'all' && p.method !== methodFilter) return false;
        if (companyFilter !== 'all' && p.companyId !== companyFilter) return false;
        if (!q) return true;
        if (serialQuery && String(p.serialNumber ?? '') === serialQuery[1]) return true;
        const companyName = companyById.get(p.companyId)?.name ?? '';
        const factor = factorById.get(p.factorId);
        const haystack = normalizeDigits(
          `${p.serialNumber ?? ''} #${p.serialNumber ?? ''} ${companyName} ${factor?.serialNumber ?? ''} #${factor?.serialNumber ?? ''} ${factor?.factorNumber ?? ''} ${p.reference} ${p.notes} ${p.datePaid} ${formatDateJalali(p.datePaid)}`
        ).toLowerCase();
        return haystack.includes(q);
      })
      .slice()
      .sort((a, b) => {
        switch (sortMode) {
          case 'date_desc':
            return (
              b.datePaid.localeCompare(a.datePaid) ||
              (b.serialNumber ?? 0) - (a.serialNumber ?? 0)
            );
          case 'date_asc':
            return (
              a.datePaid.localeCompare(b.datePaid) ||
              (a.serialNumber ?? 0) - (b.serialNumber ?? 0)
            );
          case 'amount_desc':
            return b.amount - a.amount || b.datePaid.localeCompare(a.datePaid);
          case 'amount_asc':
            return a.amount - b.amount || b.datePaid.localeCompare(a.datePaid);
          case 'serial_desc':
            return (b.serialNumber ?? 0) - (a.serialNumber ?? 0);
          case 'serial_asc':
            return (a.serialNumber ?? 0) - (b.serialNumber ?? 0);
          case 'company_asc': {
            const nameA = companyById.get(a.companyId)?.name ?? '';
            const nameB = companyById.get(b.companyId)?.name ?? '';
            return nameA.localeCompare(nameB, locale) || b.datePaid.localeCompare(a.datePaid);
          }
        }
      });
  }, [payments, search, deptFilter, methodFilter, companyFilter, sortMode, companyById, factorById, lang]);

  const filteredTotal = useMemo(
    () => roundCurrency(filtered.reduce((sum, p) => sum + p.amount, 0)),
    [filtered]
  );

  const hasFilters =
    search.trim().length > 0 ||
    deptFilter !== 'all' ||
    methodFilter !== 'all' ||
    companyFilter !== 'all';

  const selectedCompany = companyFilter !== 'all' ? companyById.get(companyFilter) : undefined;

  const chipCls = (active: boolean) =>
    `inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
      active
        ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت', 'Back')}
            title={tr('بازگشت', 'Back')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white dark:bg-emerald-600">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 sm:text-2xl">
                {tr('دفتر تسویه‌ها و پرداخت‌ها', 'Settlements Ledger')}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {formatNumber(payments.length)}{' '}
                {tr('تسویه ثبت‌شده', payments.length === 1 ? 'settlement recorded' : 'settlements recorded')}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          id="settlements-add-btn"
          onClick={() => onAddSettlement(deptFilter)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" />
          <span>{tr('ثبت تسویه جدید', 'Add Settlement')}</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <section className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr('مجموع کل تسویه‌ها', 'Total Settled')}
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            <Money amount={totals.all} rialClassName="text-emerald-700/75 dark:text-emerald-400/75" />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {getDepartmentMeta('medicine', lang).shortName} ({formatNumber(counts.med)})
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            <Money amount={totals.med} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-rose-700 dark:text-rose-400">
            {getDepartmentMeta('cosmetics', lang).shortName} ({formatNumber(counts.cos)})
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            <Money amount={totals.cos} />
          </div>
        </div>
      </section>

      {/* Search + Sort */}
      <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              id="settlements-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(
                'جستجوی شماره تسویه، شماره فاکتور، شرکت، مرجع یا یادداشت...',
                'Search settlement #, factor #, company, reference, notes...'
              )}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
            <select
              aria-label={tr('مرتب‌سازی تسویه‌ها', 'Sort settlements')}
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SettlementSortMode)}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="date_desc">{tr('جدیدترین تاریخ', 'Newest Date')}</option>
              <option value="date_asc">{tr('قدیمی‌ترین تاریخ', 'Oldest Date')}</option>
              <option value="amount_desc">{tr('بیشترین مبلغ', 'Highest Amount')}</option>
              <option value="amount_asc">{tr('کمترین مبلغ', 'Lowest Amount')}</option>
              <option value="serial_desc">{tr('شماره تسویه (جدید به قدیم)', 'Settlement # (High–Low)')}</option>
              <option value="serial_asc">{tr('شماره تسویه (قدیم به جدید)', 'Settlement # (Low–High)')}</option>
              <option value="company_asc">{tr('نام شرکت / شخص', 'Company (A–Z)')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {tr('بخش:', 'Department:')}
          </span>
          <button
            type="button"
            aria-pressed={deptFilter === 'all'}
            onClick={() => setDeptFilter('all')}
            className={chipCls(deptFilter === 'all')}
          >
            {tr('همه', 'All')} ({formatNumber(counts.all)})
          </button>
          <button
            type="button"
            aria-pressed={deptFilter === 'medicine'}
            onClick={() => setDeptFilter(deptFilter === 'medicine' ? 'all' : 'medicine')}
            className={chipCls(deptFilter === 'medicine')}
          >
            {getDepartmentMeta('medicine', lang).shortName} ({formatNumber(counts.med)})
          </button>
          <button
            type="button"
            aria-pressed={deptFilter === 'cosmetics'}
            onClick={() => setDeptFilter(deptFilter === 'cosmetics' ? 'all' : 'cosmetics')}
            className={chipCls(deptFilter === 'cosmetics')}
          >
            {getDepartmentMeta('cosmetics', lang).shortName} ({formatNumber(counts.cos)})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {tr('روش:', 'Method:')}
          </span>
          <button
            type="button"
            aria-pressed={methodFilter === 'all'}
            onClick={() => setMethodFilter('all')}
            className={chipCls(methodFilter === 'all')}
          >
            {tr('همه', 'All')}
          </button>
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={methodFilter === m}
              onClick={() => setMethodFilter(methodFilter === m ? 'all' : m)}
              className={chipCls(methodFilter === m)}
            >
              {getPaymentMethodLabel(m, lang)} ({formatNumber(counts.methodCounts[m])})
            </button>
          ))}
        </div>

        {(hasFilters || filtered.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {tr(
                  `نمایش ${formatNumber(filtered.length)} از ${formatNumber(payments.length)} تسویه`,
                  `Showing ${formatNumber(filtered.length)} of ${formatNumber(payments.length)} settlements`
                )}
              </span>
              <span>
                {tr('مجموع:', 'Total:')}{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatToman(filteredTotal)}
                </strong>
              </span>
              {selectedCompany && (
                <button
                  type="button"
                  onClick={() => onOpenCompany(selectedCompany.department, selectedCompany.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>{tr('صفحه شرکت', 'Open Company')}</span>
                  <ForwardArrow className="h-3 w-3" />
                </button>
              )}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDeptFilter('all');
                  setMethodFilter('all');
                  setCompanyFilter('all');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{tr('پاک‌کردن فیلترها', 'Clear Filters')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Wallet className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {payments.length === 0
              ? tr('هنوز تسویه‌ای ثبت نشده است', 'No settlements recorded yet')
              : tr('تسویه‌ای با این فیلترها پیدا نشد', 'No matching settlements found')}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {payments.length === 0
              ? tr(
                  'از دکمه «ثبت تسویه جدید» بالا استفاده کنید یا از داخل هر فاکتور پرداخت ثبت کنید.',
                  'Click "Add Settlement" above or record payments directly inside any factor.'
                )
              : tr(
                  'عبارت جستجو یا فیلترها را تغییر دهید.',
                  'Try adjusting your search or clearing the active filters.'
                )}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="px-3 py-3">{tr('شماره', '#')}</th>
                  <th className="px-3 py-3">{tr('تاریخ پرداخت', 'Date Paid')}</th>
                  <th className="px-3 py-3">{tr('شرکت / شخص', 'Company / Person')}</th>
                  <th className="px-3 py-3">{tr('فاکتور', 'Factor')}</th>
                  <th className="px-3 py-3 text-end">{tr('مبلغ', 'Amount')}</th>
                  <th className="px-3 py-3">{tr('روش پرداخت', 'Method')}</th>
                  <th className="px-3 py-3">{tr('مرجع / یادداشت', 'Reference / Notes')}</th>
                  <th className="px-3 py-3 text-end">{tr('عملیات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((p) => {
                  const company = companyById.get(p.companyId);
                  const factor = factorById.get(p.factorId);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onOpenFactor(p.factorId, p.id)}
                      className="cursor-pointer bg-white transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                          #{formatNumber(p.serialNumber ?? 0)}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs font-medium text-slate-700 tabular-nums dark:text-slate-200">
                        <div>{formatDateJalali(p.datePaid)}</div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {formatDateGregorian(p.datePaid)}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <CompanyTagButton
                          companyId={p.companyId}
                          companyName={company?.name ?? tr('نامشخص', 'Unknown')}
                          department={p.department}
                          active={companyFilter === p.companyId}
                          onClick={(id) =>
                            setCompanyFilter((prev) => (prev === id ? 'all' : id))
                          }
                        />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs">
                        {factor ? (
                          <div className="font-semibold text-teal-700 dark:text-teal-400">
                            #{formatNumber(factor.serialNumber)}
                            {factor.factorNumber && (
                              <span className="ms-1 font-normal text-slate-500 dark:text-slate-400">
                                {factor.factorNumber}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-end font-bold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400">
                        <Money
                          amount={p.amount}
                          rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
                        />
                      </td>
                      <td
                        className="px-3 py-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setMethodFilter((prev) => (prev === p.method ? 'all' : p.method))
                          }
                          className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all ${PAYMENT_METHOD_STYLES[p.method].badge} ${
                            methodFilter === p.method ? 'ring-2 ring-slate-500/60' : ''
                          }`}
                        >
                          {getPaymentMethodLabel(p.method, lang)}
                        </button>
                      </td>
                      <td className="max-w-xs px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {p.reference && (
                          <div className="font-medium text-slate-800 dark:text-slate-100">
                            {tr('مرجع:', 'Ref:')} {p.reference}
                          </div>
                        )}
                        {p.notes && <div className="line-clamp-1">{p.notes}</div>}
                        {!p.reference && !p.notes && <span className="text-slate-400">—</span>}
                      </td>
                      <td
                        className="px-3 py-3 text-end whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditSettlement(p)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            title={tr('ویرایش تسویه', 'Edit settlement')}
                            aria-label={tr('ویرایش تسویه', 'Edit settlement')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSettlement(p)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-800"
                            title={tr('حذف تسویه', 'Delete settlement')}
                            aria-label={tr('حذف تسویه', 'Delete settlement')}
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

          {/* Mobile Cards */}
          <div className="mt-4 space-y-3 lg:hidden">
            {filtered.map((p) => {
              const company = companyById.get(p.companyId);
              const factor = factorById.get(p.factorId);
              return (
                <article
                  key={p.id}
                  onClick={() => onOpenFactor(p.factorId, p.id)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        {tr('تسویه', 'Settle')} #{formatNumber(p.serialNumber ?? 0)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMethodFilter((prev) => (prev === p.method ? 'all' : p.method));
                        }}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${PAYMENT_METHOD_STYLES[p.method].badge}`}
                      >
                        {getPaymentMethodLabel(p.method, lang)}
                      </button>
                    </div>
                    <Money
                      amount={p.amount}
                      className="text-sm font-bold text-emerald-700 dark:text-emerald-400"
                      rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <CompanyTagButton
                      companyId={p.companyId}
                      companyName={company?.name ?? tr('نامشخص', 'Unknown')}
                      department={p.department}
                      active={companyFilter === p.companyId}
                      onClick={(id) => setCompanyFilter((prev) => (prev === id ? 'all' : id))}
                    />
                    {factor && (
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        {tr('فاکتور', 'Factor')} #{formatNumber(factor.serialNumber)}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {formatDateShort(p.datePaid)}
                  </div>

                  {(p.reference || p.notes) && (
                    <div className="mt-2 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {p.reference && (
                        <div>
                          {tr('مرجع:', 'Ref:')} {p.reference}
                        </div>
                      )}
                      {p.notes && <div>{p.notes}</div>}
                    </div>
                  )}

                  <div
                    className="mt-3 flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEditSettlement(p)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      aria-label={tr('ویرایش تسویه', 'Edit settlement')}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSettlement(p)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
                      aria-label={tr('حذف تسویه', 'Delete settlement')}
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
