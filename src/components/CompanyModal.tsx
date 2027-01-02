import { useEffect, useState, type FormEvent } from 'react';
import { Building2 } from 'lucide-react';
import {
  COMPANY_ROLES,
  type Company,
  type CompanyRole,
  type DepartmentId,
} from '../types';
import { ModalShell } from './ModalShell';
import { getCompanyRoleLabel, getDepartmentMeta, useLang } from '../lib/i18n';
import { handleRapidFormKeyDown } from '../lib/keyboardNav';

interface CompanyModalProps {
  open: boolean;
  department: DepartmentId;
  editingCompany: Company | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    role: CompanyRole;
    phone: string;
    notes: string;
  }) => Promise<void>;
}

export function CompanyModal({
  open,
  department,
  editingCompany,
  onClose,
  onSave,
}: CompanyModalProps) {
  const { lang, tr } = useLang();
  const [name, setName] = useState('');
  const [role, setRole] = useState<CompanyRole>('Distributor');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingCompany) {
      setName(editingCompany.name);
      setRole(editingCompany.role);
      setPhone(editingCompany.phone);
      setNotes(editingCompany.notes);
    } else {
      setName('');
      setRole('Distributor');
      setPhone('');
      setNotes('');
    }
    setError('');
  }, [open, editingCompany]);

  const isMed = department === 'medicine';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(tr('نام شرکت یا شخص الزامی است.', 'Company or person name is required.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: trimmedName,
        role,
        phone: phone.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('ذخیره ناموفق بود.', 'Failed to save.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      titleId="company-modal-title"
      title={
        editingCompany
          ? tr('ویرایش شرکت / شخص', 'Edit Company / Contact')
          : tr('افزودن شرکت / شخص', 'Add Company / Contact')
      }
      subtitle={`${tr('بخش', 'Department')}: ${getDepartmentMeta(department, lang).name}`}
      maxWidthClass="max-w-md"
      busy={saving}
      onClose={onClose}
      icon={
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${
            isMed ? 'bg-teal-700 dark:bg-teal-600' : 'bg-rose-600 dark:bg-rose-600'
          }`}
        >
          <Building2 className="h-4 w-4" />
        </div>
      }
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onKeyDown={handleRapidFormKeyDown}
        className="space-y-4 p-5"
      >
        <div>
          <label htmlFor="co-name" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
            {tr('نام', 'Name')} <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id="co-name"
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isMed
                ? tr('مثلاً: پخش داروی آپکس', 'e.g. Apex Pharma Distribution')
                : tr('مثلاً: واردات آرایشی لومیر', 'e.g. Lumiere Cosmetics Imports')
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="co-role" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('نقش / برچسب', 'Role / Tag')}
            </label>
            <select
              id="co-role"
              value={role}
              onChange={(e) => setRole(e.target.value as CompanyRole)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-teal-500"
            >
              {COMPANY_ROLES.map((r) => (
                <option key={r} value={r}>
                  {getCompanyRoleLabel(r, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="co-phone" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {tr('تلفن / راه ارتباطی', 'Phone / Contact')}
            </label>
            <input
              id="co-phone"
              type="text"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="021-12345678"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-start text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="co-notes" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
            {tr('یادداشت', 'Notes')}
          </label>
          <textarea
            id="co-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={tr(
              'شرایط پرداخت، نام ویزیتور، روز تحویل...',
              'Payment terms, sales rep name, delivery days...'
            )}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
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
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {tr('انصراف', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`min-h-10 rounded-xl px-5 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
              isMed ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500' : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
            }`}
          >
            {saving
              ? tr('در حال ذخیره...', 'Saving...')
              : editingCompany
                ? tr('ذخیره تغییرات', 'Save Changes')
                : tr('افزودن شرکت', 'Add Company')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
