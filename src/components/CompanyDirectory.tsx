import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  ChartColumn,
  ChevronLeft,
  FileText,
  Pencil,
  Phone,
  Pill,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  COMPANY_ROLE_LABELS,
  DEPARTMENTS,
  STATUS_LABELS,
  type CompanyComputed,
  type DepartmentId,
  type DepartmentSummary,
  type QuickImportMode,
} from '../types';
import { formatNumber, formatPercent } from '../lib/format';
import { Money } from './Money';

interface CompanyDirectoryProps {
  department: DepartmentId;
  summary: DepartmentSummary;
  companies: CompanyComputed[];
  onBack: () => void;
  onOpenStats: () => void;
  onSelectCompany: (companyId: string) => void;
  onAddCompany: () => void;
  onEditCompany: (company: CompanyComputed) => void;
  onDeleteCompany: (company: CompanyComputed) => void;
  /** Opens the AI quick-import dialog for a factor photo or pasted text. */
  onQuickImport: (mode: QuickImportMode) => void;
}

type FilterTab = 'all' | 'unsettled' | 'settled';

export function CompanyDirectory({
  department,
  summary,
  companies,
  onBack,
  onOpenStats,
  onSelectCompany,
  onAddCompany,
  onEditCompany,
  onDeleteCompany,
  onQuickImport,
}: CompanyDirectoryProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  const isMed = department === 'medicine';
  const meta = DEPARTMENTS[department];
  const Icon = isMed ? Pill : Sparkles;

  const counts = useMemo(() => {
    const unsettled = companies.filter((c) => c.factorCount > 0 && c.totalRemaining > 0.005).length;
    const settled = companies.filter((c) => c.factorCount > 0 && c.totalRemaining <= 0.005).length;
    return { all: companies.length, unsettled, settled };
  }, [companies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (filter === 'unsettled' && !(c.factorCount > 0 && c.totalRemaining > 0.005)) return false;
      if (filter === 'settled' && !(c.factorCount > 0 && c.totalRemaining <= 0.005)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        COMPANY_ROLE_LABELS[c.role].includes(q) ||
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
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="بازگشت به بخش‌ها"
            title="بازگشت به بخش‌ها"
          >
            <ArrowRight className="h-4 w-4" />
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
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-2xl">{meta.name}</h1>
              <p className="text-xs text-slate-600">
                {formatNumber(summary.companyCount)} شرکت · {formatNumber(summary.factorCount)} فاکتور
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
                ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            <ChartColumn className="h-4 w-4" />
            <span>آمار بخش</span>
          </button>
          <button
            type="button"
            onClick={onAddCompany}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
              isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>افزودن شرکت / شخص</span>
          </button>
        </div>
      </div>

      {/* Department Summary Card */}
      <section
        aria-label="خلاصه مالی بخش"
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-medium text-slate-500">مجموع فاکتورها</div>
            <div className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">
              <Money amount={summary.totalBilled} />
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">مجموع پرداختی</div>
            <div className="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums">
              <Money amount={summary.totalPaid} rialClassName="text-emerald-700/75" />
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">مجموع باقیمانده</div>
            <div
              className={`mt-0.5 text-xl font-bold tabular-nums ${
                summary.totalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              <Money
                amount={summary.totalRemaining}
                rialClassName={summary.totalRemaining > 0 ? 'text-red-600/80' : 'text-emerald-700/75'}
              />
            </div>
          </div>
        </div>
        <div className="mt-3.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${isMed ? 'bg-teal-600' : 'bg-rose-600'}`}
              style={{ width: `${paidPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-slate-600">
            <span>پیشرفت تسویه بخش</span>
            <span className="font-semibold tabular-nums">{formatPercent(paidPct)} پرداخت‌شده</span>
          </div>
        </div>
      </section>

      {/* Quick AI import bar */}
      <section
        aria-label="ثبت سریع فاکتور با هوش مصنوعی"
        className={`mt-4 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          isMed ? 'border-teal-200 bg-teal-50/60' : 'border-rose-200 bg-rose-50/60'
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
            <h2 className="text-sm font-bold text-slate-900">
              ثبت سریع فاکتور با هوش مصنوعی — عکس یا متن
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-slate-600">
              عکس یا متن فاکتور را بدهید تا بخش، تأمین‌کننده، تاریخ، مبلغ و اقلام به‌طور خودکار
              استخراج شوند.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            id="quick-photo-entry-btn"
            onClick={() => onQuickImport('photo')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Camera className="h-4 w-4 text-slate-600" />
            <span>اسکن عکس فاکتور</span>
          </button>
          <button
            type="button"
            id="quick-text-entry-btn"
            onClick={() => onQuickImport('text')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
              isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>ورود متن فاکتور</span>
          </button>
        </div>
      </section>

      {/* Search & Filter Tabs */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="directory-search" className="sr-only">
            جستجوی شرکت، نقش یا تلفن
          </label>
          <input
            id="directory-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی شرکت، نقش، تلفن..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 ps-9 pe-3 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="فیلتر وضعیت تسویه شرکت‌ها"
          className="flex rounded-xl border border-slate-200 bg-slate-100 p-1"
        >
          {(
            [
              { id: 'all', label: `همه (${formatNumber(counts.all)})` },
              { id: 'unsettled', label: `تسویه‌نشده (${formatNumber(counts.unsettled)})` },
              { id: 'settled', label: `تسویه‌شده (${formatNumber(counts.settled)})` },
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
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <Building2 className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {companies.length === 0
              ? `هنوز شرکتی در بخش ${meta.shortName} ثبت نشده است`
              : 'شرکتی با این مشخصات پیدا نشد'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {companies.length === 0
              ? 'اولین تأمین‌کننده، عمده‌فروش یا نماینده فروش خود را اضافه کنید تا ثبت فاکتورها را شروع کنید.'
              : 'عبارت جستجو را تغییر دهید یا یکی از تب‌های فیلتر را انتخاب کنید.'}
          </p>
          {companies.length === 0 && (
            <button
              type="button"
              onClick={onAddCompany}
              className={`mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${
                isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              افزودن اولین شرکت
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((company) => {
            const badge =
              company.status === 'settled'
                ? { label: STATUS_LABELS.settled, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                : company.status === 'partial'
                  ? { label: STATUS_LABELS.partial, cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                  : company.status === 'unpaid'
                    ? { label: STATUS_LABELS.unpaid, cls: 'bg-red-50 text-red-700 border-red-200' }
                    : { label: STATUS_LABELS.empty, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

            return (
              <article
                key={company.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCompany(company.id)}
                    className="group min-w-0 flex-1 text-start"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-slate-900 group-hover:text-teal-700">
                        {company.name}
                      </h2>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {COMPANY_ROLE_LABELS[company.role]}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {company.phone && (
                        <span className="inline-flex items-center gap-1" dir="ltr">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {company.phone}
                        </span>
                      )}
                      <span>{formatNumber(company.factorCount)} فاکتور</span>
                    </div>
                    {company.notes && (
                      <p className="mt-1.5 line-clamp-1 text-xs text-slate-500">{company.notes}</p>
                    )}
                  </button>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Totals row */}
                <button
                  type="button"
                  onClick={() => onSelectCompany(company.id)}
                  className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-start hover:bg-slate-100/75 lg:grid-cols-3"
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">مجموع</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      <Money amount={company.totalBilled} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">پرداختی</div>
                    <div className="text-sm font-bold text-emerald-700 tabular-nums">
                      <Money amount={company.totalPaid} rialClassName="text-emerald-700/75" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">باقیمانده</div>
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        company.totalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      <Money
                        amount={company.totalRemaining}
                        rialClassName={
                          company.totalRemaining > 0 ? 'text-red-600/80' : 'text-emerald-700/75'
                        }
                      />
                    </div>
                  </div>
                </button>

                {/* Actions row */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditCompany(company)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>ویرایش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCompany(company)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:border-red-200 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCompany(company.id)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                      isMed
                        ? 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                        : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <span>مشاهده فاکتورها</span>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
