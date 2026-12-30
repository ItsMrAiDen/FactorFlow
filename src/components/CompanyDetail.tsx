import { Fragment, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChartColumn,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  PAYMENT_METHODS,
  type CompanyComputed,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import { BalanceStatePill } from './charts';
import {
  formatDateGregorian,
  formatDateJalali,
  formatDateShort,
  formatMoney,
  formatNumber,
  formatPercent,
  formatRial,
  formatToman,
  normalizeDigits,
  roundCurrency,
  todayISO,
} from '../lib/format';
import {
  getBalanceStateLabel,
  getCompanyRoleLabel,
  getDepartmentMeta,
  getPaymentMethodLabel,
  getStatusLabel,
  useLang,
} from '../lib/i18n';
import { Money } from './Money';
import { CompanyAnalytics } from './CompanyAnalytics';

interface CompanyDetailProps {
  company: CompanyComputed;
  factors: FactorComputed[];
  onBack: () => void;
  onEditCompany: () => void;
  onAddFactor: (mode: 'manual' | 'scan' | 'text') => void;
  onEditFactor: (factor: FactorComputed) => void;
  onDeleteFactor: (factor: FactorComputed) => void;
  onViewReceipt: (factor: FactorComputed) => void;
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

function StatusBadge({ status }: { status: FactorComputed['status'] }) {
  const { lang } = useLang();
  const label = getStatusLabel(status, lang);
  if (status === 'settled') {
    return (
      <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
        {label}
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
      {label}
    </span>
  );
}

interface SettlementsPanelProps {
  factor: FactorComputed;
  isMed: boolean;
  onSavePayment: CompanyDetailProps['onSavePayment'];
  onDeletePayment: (payment: Payment) => void;
}

function SettlementsPanel({ factor, isMed, onSavePayment, onDeletePayment }: SettlementsPanelProps) {
  const { lang, isFa, tr } = useLang();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [datePaid, setDatePaid] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setDatePaid(todayISO());
    setAmount('');
    setMethod('Cash');
    setReference('');
    setNotes('');
    setError('');
  };

  const startEdit = (p: Payment) => {
    setEditingId(p.id);
    setDatePaid(p.datePaid);
    setAmount(p.amount.toFixed(0));
    setMethod(p.method);
    setReference(p.reference);
    setNotes(p.notes);
    setError('');
  };

  const handleSettleRemaining = () => {
    setEditingId(null);
    setDatePaid(todayISO());
    setAmount(factor.remainingAmount.toFixed(0));
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = roundCurrency(Number(amount));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError(
        tr(
          `مبلغ پرداخت معتبری بزرگ‌تر از ${formatToman(0)} وارد کنید.`,
          `Enter a valid payment amount greater than ${formatToman(0)}.`
        )
      );
      return;
    }
    if (!datePaid) {
      setError(tr('تاریخ پرداخت را انتخاب کنید.', 'Select a payment date.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSavePayment(factor, {
        id: editingId ?? undefined,
        datePaid,
        amount: numeric,
        method,
        reference: reference.trim(),
        notes: notes.trim(),
      });
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('ذخیره پرداخت ناموفق بود.', 'Failed to save payment.'));
    } finally {
      setSaving(false);
    }
  };

  const amountNumber = Number(amount);
  const balanceState = getFactorBalanceState(factor);
  const isOverpaid = factor.overpaidAmount > 0.005;

  return (
    <div className="border-t border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {tr('پرداخت‌های تسویه', 'Settlement Payments')} ({formatNumber(factor.payments.length)})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {tr('فاکتور شماره', 'Factor #')} {formatNumber(factor.serialNumber)}
            {factor.factorNumber ? ` · ${factor.factorNumber}` : ''}
          </span>
        </div>

        {factor.remainingAmount > 0.005 && (
          <button
            type="button"
            onClick={handleSettleRemaining}
            className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {tr('تسویه باقیمانده', 'Settle Remaining')} ({formatToman(factor.remainingAmount)})
            </span>
          </button>
        )}
      </div>

      {isOverpaid && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-5 ${
            balanceState === 'overpaid_we_are_owed'
              ? 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800/80 dark:bg-indigo-950/50 dark:text-indigo-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">
              {balanceState === 'overpaid_we_are_owed'
                ? tr('تسویه‌شده — طلبکاریم', 'Settled — Overpaid (They Owe Us)')
                : tr('تسویه‌شده — ما بدهکاریم', 'Settled — Overpaid (We Owe Them)')}
            </span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold dark:bg-slate-900/80">
              {getBalanceStateLabel(balanceState, lang)}
            </span>
            <Money
              amount={factor.overpaidAmount}
              className="font-bold"
            />
          </div>
          <p className="mt-1">
            {balanceState === 'overpaid_we_are_owed'
              ? tr(
                  'مبلغ پرداختی از مبلغ کل فاکتور بیشتر است؛ مبلغ اضافه به‌عنوان طلب شما از تأمین‌کننده در نظر گرفته می‌شود.',
                  'Payments exceed the total factor amount; the surplus is recorded as owed back to your store.'
                )
              : tr(
                  'مبلغ پرداختی به این تأمین‌کننده از مبلغ کل فاکتور بیشتر است؛ مبلغ اضافه به‌عنوان بدهی شما به تأمین‌کننده در نظر گرفته می‌شود.',
                  'Received amount exceeds the total factor amount; the surplus is owed back to the supplier.'
                )}
          </p>
        </div>
      )}

      {/* Recorded Payments List */}
      <div className="mt-3">
        {factor.payments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            {tr(
              'هنوز پرداختی برای این فاکتور ثبت نشده است. برای ثبت تسویه جزئی یا کامل از فرم زیر استفاده کنید.',
              'No payments recorded for this factor yet. Use the form below to log a partial or full payment.'
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {factor.payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatDateShort(p.datePaid)}
                  </span>
                  <Money
                    amount={p.amount}
                    className="font-bold text-emerald-700 dark:text-emerald-400"
                    rialClassName="text-emerald-600/70 dark:text-emerald-400/75"
                  />
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {getPaymentMethodLabel(p.method, lang)}
                  </span>
                  {p.reference && (
                    <span className="text-slate-600 dark:text-slate-300">
                      {tr('مرجع:', 'Ref:')} {p.reference}
                    </span>
                  )}
                  {p.notes && <span className="text-slate-500 dark:text-slate-400">{p.notes}</span>}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    title={tr('ویرایش پرداخت', 'Edit payment')}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePayment(p)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/60"
                    title={tr('حذف پرداخت', 'Delete payment')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Payment Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {editingId ? tr('ویرایش پرداخت', 'Edit Payment') : tr('+ ثبت پرداخت', '+ Record Payment')}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              {tr('لغو ویرایش', 'Cancel Edit')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor={`pay-date-${factor.id}`} className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {tr('تاریخ پرداخت', 'Date Paid')}
            </label>
            <input
              id={`pay-date-${factor.id}`}
              type="date"
              required
              value={datePaid}
              onChange={(e) => setDatePaid(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            />
            {isFa && datePaid && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                شمسی: {formatDateJalali(datePaid)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={`pay-amount-${factor.id}`} className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {tr('مبلغ (تومان)', 'Amount (Toman)')}
            </label>
            <input
              id={`pay-amount-${factor.id}`}
              type="number"
              step="1"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={
                factor.remainingAmount > 0
                  ? formatNumber(Math.round(factor.remainingAmount))
                  : '0'
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            />
            {Number.isFinite(amountNumber) && amountNumber > 0 && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {tr('معادل ریالی:', 'Rial equiv:')} {formatRial(amountNumber)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={`pay-method-${factor.id}`} className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {tr('روش پرداخت', 'Method')}
            </label>
            <select
              id={`pay-method-${factor.id}`}
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {getPaymentMethodLabel(m, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`pay-ref-${factor.id}`} className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {tr('شماره پیگیری', 'Reference #')}
            </label>
            <input
              id={`pay-ref-${factor.id}`}
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={tr('شماره تراکنش / چک', 'Transaction or check #')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            />
          </div>

          <div>
            <label htmlFor={`pay-notes-${factor.id}`} className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {tr('یادداشت', 'Notes')}
            </label>
            <input
              id={`pay-notes-${factor.id}`}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr('یادداشت اختیاری', 'Optional note')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            />
          </div>
        </div>

        {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

        <div className="mt-2.5 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
              isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
            }`}
          >
            {saving
              ? tr('در حال ذخیره...', 'Saving...')
              : editingId
                ? tr('به‌روزرسانی پرداخت', 'Update Payment')
                : tr('ثبت پرداخت', 'Save Payment')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CompanyDetail({
  company,
  factors,
  onBack,
  onEditCompany,
  onAddFactor,
  onEditFactor,
  onDeleteFactor,
  onViewReceipt,
  onSavePayment,
  onDeletePayment,
}: CompanyDetailProps) {
  const { lang, isFa, tr } = useLang();
  const [search, setSearch] = useState('');
  const [expandedFactorId, setExpandedFactorId] = useState<string | null>(null);
  const [tab, setTab] = useState<'factors' | 'analytics'>('factors');

  const isMed = company.department === 'medicine';
  const BackArrow = isFa ? ArrowRight : ArrowLeft;

  const filteredFactors = useMemo(() => {
    const rawQuery = normalizeDigits(search.trim()).toLowerCase();
    // "فاکتور ۳" / "شماره 3" / "factor 3" / "#3" are treated as a direct sequential-number lookup.
    const serialQuery = /^(?:#|فاکتور|شماره|factor|inv\.?)?\s*(\d+)$/i.exec(rawQuery);
    const q = rawQuery;
    return factors
      .filter((f) => {
        if (!q) return true;
        if (serialQuery && String(f.serialNumber) === serialQuery[1]) return true;
        const haystack = normalizeDigits(
          `${f.serialNumber} #${f.serialNumber} ${f.factorNumber} ${f.items} ${f.notes} ${f.date}`
        ).toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
      });
  }, [factors, search]);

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
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={tr('بازگشت به فهرست', 'Back to directory')}
          >
            <BackArrow className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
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
              {company.notes && <span>· {company.notes}</span>}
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
                title={`${tr('پرداخت‌شده:', 'Paid:')} ${formatMoney(company.totalPaid)} (${formatPercent(paidPct)})`}
              />
              <div
                className="h-full bg-red-500"
                style={{ width: `${remainingPct}%` }}
                title={`${tr('باقیمانده:', 'Remaining:')} ${formatMoney(company.totalRemaining)} (${formatPercent(remainingPct)})`}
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
          onClick={() => setTab('factors')}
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
          onClick={() => setTab('analytics')}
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
        <CompanyAnalytics company={company} factors={factors} />
      ) : (
        <>
      {/* Search Bar */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(
              'جستجوی شماره ترتیبی، شماره فاکتور یا نام کالا...',
              'Search serial #, factor #, or items...'
            )}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr(
            'برای مشاهده جزئیات تسویه، روی هر ردیف فاکتور کلیک کنید.',
            'Click any factor row to view or record payment settlements.'
          )}
        </p>
      </div>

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
          {factors.length === 0 && (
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
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table (lg+) */}
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="w-8 px-3 py-3" />
                  <th className="px-3 py-3">{tr('تاریخ', 'Date')}</th>
                  <th className="px-3 py-3">{tr('شماره ترتیبی / فاکتور', 'Serial / Factor #')}</th>
                  <th className="px-3 py-3">{tr('محصولات / اقلام', 'Products / Items')}</th>
                  <th className="px-3 py-3">{tr('جهت', 'Direction')}</th>
                  <th className="px-3 py-3 text-end">{tr('مبلغ کل', 'Total')}</th>
                  <th className="px-3 py-3 text-end">{tr('پرداخت‌شده', 'Paid')}</th>
                  <th className="px-3 py-3 text-end">{tr('باقیمانده', 'Remaining')}</th>
                  <th className="px-3 py-3">{tr('وضعیت', 'Status')}</th>
                  <th className="px-3 py-3 text-center">{tr('عکس', 'Photo')}</th>
                  <th className="px-3 py-3 text-end">{tr('عملیات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredFactors.map((f) => {
                  const expanded = expandedFactorId === f.id;
                  return (
                    <Fragment key={f.id}>
                      <tr
                        onClick={() => toggleExpand(f.id)}
                        className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                          expanded ? 'bg-slate-50 dark:bg-slate-800/60' : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        <td className="px-3 py-3 text-slate-500 dark:text-slate-400">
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
                            className="rounded-md p-1 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                          >
                            {expanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs font-medium text-slate-700 tabular-nums dark:text-slate-200">
                          {isFa ? (
                            <>
                              <div>{formatDateJalali(f.date)}</div>
                              <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                {formatDateGregorian(f.date)}
                              </div>
                            </>
                          ) : (
                            <div>{formatDateGregorian(f.date)}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            #{formatNumber(f.serialNumber)}
                          </div>
                          {f.factorNumber && (
                            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                              {tr('فاکتور:', 'Inv:')} {f.factorNumber}
                            </div>
                          )}
                        </td>
                        <td className="max-w-xs px-3 py-3 text-xs text-slate-700 dark:text-slate-200">
                          <div className="line-clamp-2">{f.items || '—'}</div>
                          {f.notes && (
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                              {f.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs">
                          <BalanceStatePill factor={f} />
                        </td>
                        <td className="px-3 py-3 text-end font-semibold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                          <Money amount={f.totalAmount} />
                        </td>
                        <td className="px-3 py-3 text-end font-semibold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400">
                          <Money amount={f.paidAmount} rialClassName="text-emerald-600/70 dark:text-emerald-400/75" />
                        </td>
                        <td
                          className={`px-3 py-3 text-end font-bold whitespace-nowrap tabular-nums ${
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
                              {tr('اضافه‌پرداخت:', 'Overpaid:')} {formatToman(f.overpaidAmount)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusBadge status={f.status} />
                        </td>
                        <td
                          className="px-3 py-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {f.hasReceipt ? (
                            <button
                              type="button"
                              onClick={() => onViewReceipt(f)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-teal-700 transition-colors hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-400 dark:hover:bg-teal-950/60"
                              title={tr('مشاهده عکس رسید', 'View receipt photo')}
                              aria-label={tr('مشاهده عکس رسید', 'View receipt photo')}
                            >
                              <ImageIcon className="h-4 w-4" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-300 dark:text-slate-600">—</span>
                          )}
                        </td>
                        <td
                          className="px-3 py-3 text-end whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditFactor(f)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                              title={tr('ویرایش فاکتور', 'Edit factor')}
                              aria-label={tr('ویرایش فاکتور', 'Edit factor')}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFactor(f)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/60"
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
                          <td colSpan={11} className="p-0">
                            <SettlementsPanel
                              factor={f}
                              isMed={isMed}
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
              return (
                <div
                  key={f.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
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
                            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                              {tr('فاکتور', 'Factor')} #{formatNumber(f.serialNumber)}
                            </span>
                            {f.factorNumber && (
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {f.factorNumber}
                              </span>
                            )}
                            <StatusBadge status={f.status} />
                            <BalanceStatePill factor={f} />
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
                      {f.notes && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{f.notes}</p>}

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
                                {tr('اضافه‌پرداخت:', 'Overpaid:')} {formatToman(f.overpaidAmount)}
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
                    <SettlementsPanel
                      factor={f}
                      isMed={isMed}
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
