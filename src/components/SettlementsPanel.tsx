import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Pencil, Trash2, Wallet } from 'lucide-react';
import {
  PAYMENT_METHODS,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import { getFactorBalanceState } from '../lib/compute';
import {
  formatDateShort,
  formatNumber,
  formatRial,
  formatToman,
  roundCurrency,
  todayISO,
} from '../lib/format';
import { getBalanceStateLabel, getPaymentMethodLabel, useLang } from '../lib/i18n';
import { JalaliDateInput } from './JalaliDateInput';
import { Money } from './Money';

export interface SettlementsPanelProps {
  factor: FactorComputed;
  isMed: boolean;
  idPrefix?: string;
  highlightedPaymentId?: string;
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

export function SettlementsPanel({
  factor,
  isMed,
  idPrefix = '',
  highlightedPaymentId,
  onSavePayment,
  onDeletePayment,
}: SettlementsPanelProps) {
  const { lang, tr } = useLang();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [datePaid, setDatePaid] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!highlightedPaymentId) return;
    const match = factor.payments.find((p) => p.id === highlightedPaymentId);
    if (!match) return;
    setEditingId(match.id);
    setDatePaid(match.datePaid);
    setAmount(match.amount.toFixed(0));
    setMethod(match.method);
    setReference(match.reference);
    setNotes(match.notes);
    setError('');
  }, [highlightedPaymentId, factor.payments]);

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
    if (editingId === p.id) {
      resetForm();
      return;
    }
    setEditingId(p.id);
    setDatePaid(p.datePaid);
    setAmount(p.amount.toFixed(0));
    setMethod(p.method);
    setReference(p.reference);
    setNotes(p.notes);
    setError('');
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      amountInputRef.current?.focus();
    }, 50);
  };

  const handleSettleRemaining = () => {
    setEditingId(null);
    setDatePaid(todayISO());
    setAmount(factor.remainingAmount.toFixed(0));
    setError('');
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      amountInputRef.current?.focus();
    }, 50);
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
      setError(
        err instanceof Error ? err.message : tr('ذخیره پرداخت ناموفق بود.', 'Failed to save payment.')
      );
    } finally {
      setSaving(false);
    }
  };

  const amountNumber = Number(amount);
  const balanceState = getFactorBalanceState(factor);
  const isOverpaid = factor.overpaidAmount > 0.005;

  return (
    <div id={`${idPrefix}settlements-panel-${factor.id}`}>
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
            <Money amount={factor.overpaidAmount} className="font-bold" />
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

      {/* Interactive Recorded Payments List */}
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
            {factor.payments.map((p) => {
              const isSelected = editingId === p.id || highlightedPaymentId === p.id;
              return (
                <div
                  key={p.id}
                  id={`${idPrefix}payment-row-${p.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => startEdit(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      startEdit(p);
                    }
                  }}
                  aria-pressed={editingId === p.id}
                  title={tr('برای مشاهده و ویرایش پرداخت کلیک کنید', 'Click to view or edit payment')}
                  className={`flex cursor-pointer flex-col gap-2 rounded-lg border px-3 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    isSelected
                      ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/40 dark:border-teal-500 dark:bg-teal-950/40'
                      : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-teal-700 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {p.serialNumber && (
                      <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {tr(`تسویه #${formatNumber(p.serialNumber)}`, `Settle #${p.serialNumber}`)}
                      </span>
                    )}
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
                    {editingId === p.id && (
                      <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-teal-600">
                        {tr('در حال ویرایش', 'Editing')}
                      </span>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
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
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Payment Form */}
      <form
        ref={formRef}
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
          <div className="sm:col-span-2 lg:col-span-2">
            <label
              htmlFor={`${idPrefix}pay-date-${factor.id}`}
              className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {tr('تاریخ پرداخت (شمسی)', 'Date Paid (Jalali)')}
            </label>
            <JalaliDateInput
              id={`${idPrefix}pay-date-${factor.id}`}
              required
              compact
              value={datePaid}
              onChange={setDatePaid}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}pay-amount-${factor.id}`}
              className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {tr('مبلغ (تومان)', 'Amount (Toman)')}
            </label>
            <input
              ref={amountInputRef}
              id={`${idPrefix}pay-amount-${factor.id}`}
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
            <label
              htmlFor={`${idPrefix}pay-method-${factor.id}`}
              className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {tr('روش پرداخت', 'Method')}
            </label>
            <select
              id={`${idPrefix}pay-method-${factor.id}`}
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
            <label
              htmlFor={`${idPrefix}pay-ref-${factor.id}`}
              className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {tr('شماره پیگیری', 'Reference #')}
            </label>
            <input
              id={`${idPrefix}pay-ref-${factor.id}`}
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={tr('شماره تراکنش / چک', 'Transaction or check #')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}pay-notes-${factor.id}`}
              className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              {tr('یادداشت', 'Notes')}
            </label>
            <input
              id={`${idPrefix}pay-notes-${factor.id}`}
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
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              isMed
                ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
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
