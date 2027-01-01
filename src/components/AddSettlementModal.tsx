import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Wallet } from 'lucide-react';
import {
  PAYMENT_METHODS,
  type Company,
  type DepartmentId,
  type FactorComputed,
  type Payment,
  type PaymentMethod,
} from '../types';
import { formatNumber, formatRial, formatToman, roundCurrency, todayISO } from '../lib/format';
import { getDepartmentMeta, getPaymentMethodLabel, useLang } from '../lib/i18n';
import { JalaliDateInput } from './JalaliDateInput';
import { ModalShell } from './ModalShell';

interface AddSettlementModalProps {
  open: boolean;
  companies: Company[];
  factors: FactorComputed[];
  editingPayment: Payment | null;
  nextSerialNumber: number;
  initialDepartment?: DepartmentId | 'all';
  onClose: () => void;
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
}

export function AddSettlementModal({
  open,
  companies,
  factors,
  editingPayment,
  nextSerialNumber,
  initialDepartment = 'all',
  onClose,
  onSavePayment,
}: AddSettlementModalProps) {
  const { lang, tr } = useLang();
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'all'>('all');
  const [companyId, setCompanyId] = useState('');
  const [factorId, setFactorId] = useState('');
  const [datePaid, setDatePaid] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const companyById = useMemo(() => {
    const map = new Map<string, Company>();
    for (const c of companies) map.set(c.id, c);
    return map;
  }, [companies]);

  const availableCompanies = useMemo(() => {
    const withFactors = new Set(factors.map((f) => f.companyId));
    return companies
      .filter((c) => (deptFilter === 'all' || c.department === deptFilter) && withFactors.has(c.id))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, lang === 'en' ? 'en' : 'fa'));
  }, [companies, factors, deptFilter, lang]);

  const availableFactors = useMemo(() => {
    if (!companyId) return [];
    return factors
      .filter((f) => f.companyId === companyId)
      .slice()
      .sort((a, b) => {
        const aOpen = a.remainingAmount > 0.005 ? 0 : 1;
        const bOpen = b.remainingAmount > 0.005 ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return b.date.localeCompare(a.date) || b.serialNumber - a.serialNumber;
      });
  }, [factors, companyId]);

  const selectedFactor = useMemo(
    () => factors.find((f) => f.id === factorId) ?? null,
    [factors, factorId]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setSaving(false);

    if (editingPayment) {
      setDeptFilter(editingPayment.department);
      setCompanyId(editingPayment.companyId);
      setFactorId(editingPayment.factorId);
      setDatePaid(editingPayment.datePaid);
      setAmount(editingPayment.amount.toFixed(0));
      setMethod(editingPayment.method);
      setReference(editingPayment.reference);
      setNotes(editingPayment.notes);
      return;
    }

    const startDept = initialDepartment;
    setDeptFilter(startDept);
    const withFactors = new Set(factors.map((f) => f.companyId));
    const firstCompany = companies.find(
      (c) => (startDept === 'all' || c.department === startDept) && withFactors.has(c.id)
    );
    const firstCompanyId = firstCompany?.id ?? '';
    setCompanyId(firstCompanyId);
    const firstOpenFactor =
      factors.find((f) => f.companyId === firstCompanyId && f.remainingAmount > 0.005) ??
      factors.find((f) => f.companyId === firstCompanyId);
    setFactorId(firstOpenFactor?.id ?? '');
    setDatePaid(todayISO());
    setAmount('');
    setMethod('Cash');
    setReference('');
    setNotes('');
  }, [open, editingPayment, initialDepartment, companies, factors]);

  const handleDeptChange = (nextDept: DepartmentId | 'all') => {
    setDeptFilter(nextDept);
    const withFactors = new Set(factors.map((f) => f.companyId));
    const nextCompanies = companies.filter(
      (c) => (nextDept === 'all' || c.department === nextDept) && withFactors.has(c.id)
    );
    if (!nextCompanies.some((c) => c.id === companyId)) {
      const nextCoId = nextCompanies[0]?.id ?? '';
      setCompanyId(nextCoId);
      const nextFactor =
        factors.find((f) => f.companyId === nextCoId && f.remainingAmount > 0.005) ??
        factors.find((f) => f.companyId === nextCoId);
      setFactorId(nextFactor?.id ?? '');
    }
  };

  const handleCompanyChange = (nextCompanyId: string) => {
    setCompanyId(nextCompanyId);
    const nextFactor =
      factors.find((f) => f.companyId === nextCompanyId && f.remainingAmount > 0.005) ??
      factors.find((f) => f.companyId === nextCompanyId);
    setFactorId(nextFactor?.id ?? '');
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFactor) {
      setError(tr('لطفاً یک فاکتور برای ثبت تسویه انتخاب کنید.', 'Select a factor to settle.'));
      return;
    }
    const numeric = roundCurrency(Number(amount));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError(
        tr(
          `مبلغ معتبری بزرگ‌تر از ${formatToman(0)} وارد کنید.`,
          `Enter a valid amount greater than ${formatToman(0)}.`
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
      await onSavePayment(selectedFactor, {
        id: editingPayment?.id,
        datePaid,
        amount: numeric,
        method,
        reference: reference.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : tr('ثبت تسویه ناموفق بود.', 'Failed to save settlement.')
      );
    } finally {
      setSaving(false);
    }
  };

  const serialLabel = editingPayment?.serialNumber ?? nextSerialNumber;
  const amountNumber = Number(amount);

  return (
    <ModalShell
      open={open}
      titleId="add-settlement-modal-title"
      title={
        editingPayment
          ? tr(`ویرایش تسویه #${formatNumber(serialLabel)}`, `Edit Settlement #${serialLabel}`)
          : tr(`ثبت تسویه جدید (#${formatNumber(serialLabel)})`, `Add Settlement (#${serialLabel})`)
      }
      subtitle={
        editingPayment
          ? `${companyById.get(editingPayment.companyId)?.name ?? ''}${
              selectedFactor ? ` · ${tr('فاکتور', 'Factor')} #${formatNumber(selectedFactor.serialNumber)}` : ''
            }`
          : tr(
              'تسویه جدید با شماره ترتیبی ذخیره می‌شود و مانده فاکتور بلافاصله به‌روز می‌شود.',
              'Each settlement receives a sequential number and updates factor balances immediately.'
            )
      }
      maxWidthClass="max-w-lg"
      busy={saving}
      onClose={onClose}
      icon={
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white dark:bg-emerald-600">
          <Wallet className="h-4 w-4" />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="max-h-[82vh] space-y-4 overflow-y-auto p-5">
        {!editingPayment && (
          <>
            {factors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {tr(
                  'هنوز فاکتوری برای ثبت تسویه وجود ندارد. ابتدا یک شرکت و فاکتور اضافه کنید.',
                  'No factors exist yet. Add a company and factor first before recording a settlement.'
                )}
              </div>
            ) : (
              <>
                {/* Department Filter */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: tr('همه بخش‌ها', 'All Departments') },
                      { id: 'medicine', label: getDepartmentMeta('medicine', lang).shortName },
                      { id: 'cosmetics', label: getDepartmentMeta('cosmetics', lang).shortName },
                    ] as const
                  ).map((item) => {
                    const active = deptFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleDeptChange(item.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {/* Company & Factor Selectors */}
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label
                      htmlFor="add-settle-company"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {tr('شرکت / شخص', 'Company / Person')} *
                    </label>
                    <select
                      id="add-settle-company"
                      required
                      value={companyId}
                      onChange={(e) => handleCompanyChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {availableCompanies.length === 0 && (
                        <option value="">{tr('شرکتی دارای فاکتور نیست', 'No companies with factors')}</option>
                      )}
                      {availableCompanies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({getDepartmentMeta(c.department, lang).shortName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="add-settle-factor"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {tr('فاکتور مرتبط', 'Linked Factor')} *
                    </label>
                    <select
                      id="add-settle-factor"
                      required
                      value={factorId}
                      onChange={(e) => setFactorId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {availableFactors.length === 0 && (
                        <option value="">{tr('فاکتوری موجود نیست', 'No factors available')}</option>
                      )}
                      {availableFactors.map((f) => (
                        <option key={f.id} value={f.id}>
                          #{formatNumber(f.serialNumber)}
                          {f.factorNumber ? ` (${f.factorNumber})` : ''} ·{' '}
                          {f.remainingAmount > 0.005
                            ? `${tr('مانده:', 'Rem:')} ${formatToman(f.remainingAmount)}`
                            : tr('تسویه‌شده', 'Settled')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {selectedFactor && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50">
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {tr('کل:', 'Total:')} {formatToman(selectedFactor.totalAmount)} ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400">
                  {tr('پرداختی:', 'Paid:')} {formatToman(selectedFactor.paidAmount)}
                </span>
              </div>
              <div
                className={
                  selectedFactor.remainingAmount > 0.005
                    ? 'font-bold text-red-700 dark:text-red-400'
                    : 'font-bold text-emerald-700 dark:text-emerald-400'
                }
              >
                {tr('باقیمانده:', 'Remaining:')} {formatToman(selectedFactor.remainingAmount)}
              </div>
            </div>
            {selectedFactor.remainingAmount > 0.005 && !editingPayment && (
              <button
                type="button"
                onClick={() => setAmount(selectedFactor.remainingAmount.toFixed(0))}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{tr('تسویه باقیمانده', 'Settle Remaining')}</span>
              </button>
            )}
          </div>
        )}

        {/* Jalali Date */}
        <div>
          <label
            htmlFor="add-settle-date"
            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {tr('تاریخ پرداخت (شمسی)', 'Payment Date (Jalali)')} *
          </label>
          <JalaliDateInput
            id="add-settle-date"
            required
            value={datePaid}
            onChange={setDatePaid}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="add-settle-amount"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {tr('مبلغ پرداخت (تومان)', 'Amount (Toman)')} *
            </label>
            <input
              id="add-settle-amount"
              type="number"
              step="1"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={
                selectedFactor && selectedFactor.remainingAmount > 0
                  ? formatNumber(Math.round(selectedFactor.remainingAmount))
                  : '0'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {Number.isFinite(amountNumber) && amountNumber > 0 && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {tr('معادل ریالی:', 'Rial equiv:')} {formatRial(amountNumber)}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="add-settle-method"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {tr('روش پرداخت', 'Payment Method')}
            </label>
            <select
              id="add-settle-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {getPaymentMethodLabel(m, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="add-settle-ref"
            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {tr('شماره پیگیری / چک', 'Reference / Check #')}
          </label>
          <input
            id="add-settle-ref"
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={tr('مثلاً: TRX-88412 یا شماره چک', 'e.g. TRX-88412 or check #')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="add-settle-notes"
            className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {tr('یادداشت تسویه (اختیاری)', 'Notes (optional)')}
          </label>
          <textarea
            id="add-settle-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={tr('توضیحات پرداخت، قسط اول، نام تحویل‌گیرنده...', 'Installment note, recipient, bank details...')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-9 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {tr('انصراف', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || !selectedFactor}
            className="min-h-9 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {saving
              ? tr('در حال ذخیره...', 'Saving...')
              : editingPayment
                ? tr('ذخیره تغییرات', 'Save Changes')
                : tr('ثبت تسویه', 'Save Settlement')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
