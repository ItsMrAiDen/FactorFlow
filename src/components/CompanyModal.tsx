import { useEffect, useState, type FormEvent } from 'react';
import { Building2 } from 'lucide-react';
import {
  COMPANY_ROLES,
  COMPANY_ROLE_LABELS,
  DEPARTMENTS,
  type Company,
  type CompanyRole,
  type DepartmentId,
} from '../types';
import { ModalShell } from './ModalShell';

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
      setError('نام شرکت یا شخص الزامی است.');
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
      setError(err instanceof Error ? err.message : 'ذخیره ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      titleId="company-modal-title"
      title={editingCompany ? 'ویرایش شرکت / شخص' : 'افزودن شرکت / شخص'}
      subtitle={`بخش: ${DEPARTMENTS[department].name}`}
      maxWidthClass="max-w-md"
      busy={saving}
      onClose={onClose}
      icon={
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-white ${
            isMed ? 'bg-teal-700' : 'bg-rose-600'
          }`}
        >
          <Building2 className="h-4 w-4" />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
        <div>
          <label htmlFor="co-name" className="mb-1.5 block text-xs font-semibold text-slate-700">
            نام <span className="text-red-600">*</span>
          </label>
          <input
            id="co-name"
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isMed ? 'مثلاً: پخش داروی آپکس' : 'مثلاً: واردات آرایشی لومیر'}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="co-role" className="mb-1.5 block text-xs font-semibold text-slate-700">
              نقش / برچسب
            </label>
            <select
              id="co-role"
              value={role}
              onChange={(e) => setRole(e.target.value as CompanyRole)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {COMPANY_ROLES.map((r) => (
                <option key={r} value={r}>
                  {COMPANY_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="co-phone" className="mb-1.5 block text-xs font-semibold text-slate-700">
              تلفن / راه ارتباطی
            </label>
            <input
              id="co-phone"
              type="text"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="021-12345678"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-end text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="co-notes" className="mb-1.5 block text-xs font-semibold text-slate-700">
            یادداشت
          </label>
          <textarea
            id="co-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="شرایط پرداخت، نام ویزیتور، روز تحویل..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              isMed ? 'bg-teal-700 hover:bg-teal-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {saving ? 'در حال ذخیره...' : editingCompany ? 'ذخیره تغییرات' : 'افزودن شرکت'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
