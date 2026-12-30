import { useEffect, useRef, useState } from 'react';
import { Check, Package, Pencil, StickyNote, X } from 'lucide-react';
import type { FactorComputed } from '../types';
import { useLang } from '../lib/i18n';

type TextFieldKey = 'items' | 'notes';

interface EditableFactorTextCardsProps {
  factor: FactorComputed;
  variant?: 'modal' | 'drawer';
  idPrefix?: string;
  onSaveFactorText: (
    factor: FactorComputed,
    patch: { items: string; notes: string }
  ) => Promise<void>;
  onEditingChange?: (editing: boolean) => void;
}

/**
 * Shared inline-editable cards for a factor's Products / Items Description and Factor Notes.
 * Used in both FactorDetailModal and CompanyDetail's ExpandedFactorDrawer.
 */
export function EditableFactorTextCards({
  factor,
  variant = 'modal',
  idPrefix = '',
  onSaveFactorText,
  onEditingChange,
}: EditableFactorTextCardsProps) {
  const { tr } = useLang();
  const [editingField, setEditingField] = useState<TextFieldKey | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setEditingField(null);
    setDraft('');
    setError('');
  }, [factor.id]);

  useEffect(() => {
    onEditingChange?.(editingField !== null);
  }, [editingField, onEditingChange]);

  useEffect(() => {
    if (!editingField) return;
    const t = setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 20);
    return () => clearTimeout(t);
  }, [editingField]);

  const startEditing = (field: TextFieldKey) => {
    setError('');
    setEditingField(field);
    setDraft(field === 'items' ? factor.items : factor.notes);
  };

  const cancelEditing = () => {
    setEditingField(null);
    setDraft('');
    setError('');
  };

  const commitSave = async () => {
    if (!editingField || saving) return;
    const nextValue = draft.trim();
    const patch = {
      items: editingField === 'items' ? nextValue : factor.items,
      notes: editingField === 'notes' ? nextValue : factor.notes,
    };

    if (patch.items === factor.items && patch.notes === factor.notes) {
      cancelEditing();
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSaveFactorText(factor, patch);
      setEditingField(null);
      setDraft('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('ذخیره تغییرات ناموفق بود.', 'Failed to save changes.')
      );
    } finally {
      setSaving(false);
    }
  };

  const isMed = factor.department === 'medicine';
  const cardSurface =
    variant === 'modal'
      ? 'rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50'
      : 'rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40';

  const fields: Array<{
    key: TextFieldKey;
    title: string;
    value: string;
    emptyText: string;
    placeholder: string;
    icon: typeof Package;
    iconCls: string;
  }> = [
    {
      key: 'items',
      title: tr('شرح کامل محصولات و اقلام', 'Full Products & Items Description'),
      value: factor.items,
      emptyText: tr('شرحی ثبت نشده است — برای افزودن کلیک کنید.', 'No items description recorded — click to add.'),
      placeholder: isMed
        ? tr(
            'مثلاً: آموکسی‌سیلین ۵۰۰ میلی‌گرم (۴۰ جعبه)، ایبوپروفن ۴۰۰ میلی‌گرم...',
            'e.g. Amoxicillin 500mg (40 boxes), Ibuprofen 400mg...'
          )
        : tr(
            'مثلاً: ضدآفتاب SPF 50 (۲۴ عدد)، شوینده صورت (۳۶ عدد)...',
            'e.g. Sunscreen SPF 50 (24 pcs), Facial cleanser (36 pcs)...'
          ),
      icon: Package,
      iconCls: 'text-teal-600 dark:text-teal-400',
    },
    {
      key: 'notes',
      title: tr('توضیحات و یادداشت فاکتور', 'Factor Notes & Memo'),
      value: factor.notes,
      emptyText: tr('یادداشتی ثبت نشده است — برای افزودن کلیک کنید.', 'No notes recorded — click to add.'),
      placeholder: tr(
        'تخفیف، مالیات، تاریخ انقضا، سررسید چک...',
        'Discounts, tax, expiry date, check due date...'
      ),
      icon: StickyNote,
      iconCls: 'text-amber-600 dark:text-amber-400',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {fields.map((field) => {
        const Icon = field.icon;
        const isEditing = editingField === field.key;
        const hasValue = Boolean(field.value.trim());

        return (
          <div key={field.key} className={cardSurface}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${field.iconCls}`} />
                <span>{field.title}</span>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  id={`${idPrefix}edit-${field.key}-${factor.id}`}
                  onClick={() => startEditing(field.key)}
                  className="inline-flex min-h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                >
                  <Pencil className="h-3 w-3" />
                  <span>
                    {hasValue ? tr('ویرایش', 'Edit') : tr('افزودن', 'Add')}
                  </span>
                </button>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-2">
                <textarea
                  ref={textareaRef}
                  id={`${idPrefix}input-${field.key}-${factor.id}`}
                  rows={3}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelEditing();
                    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void commitSave();
                    }
                  }}
                  placeholder={field.placeholder}
                  className="w-full rounded-lg border border-teal-500 bg-white px-2.5 py-2 text-xs leading-5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/25 dark:border-teal-600 dark:bg-slate-950 dark:text-slate-100"
                />
                {error && (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={cancelEditing}
                    disabled={saving}
                    className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{tr('انصراف', 'Cancel')}</span>
                  </button>
                  <button
                    type="button"
                    id={`${idPrefix}save-${field.key}-${factor.id}`}
                    onClick={() => void commitSave()}
                    disabled={saving}
                    className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{saving ? tr('در حال ذخیره...', 'Saving...') : tr('ذخیره', 'Save')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => startEditing(field.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    startEditing(field.key);
                  }
                }}
                title={tr('برای ویرایش کلیک کنید', 'Click to edit')}
                className="group cursor-pointer rounded-lg px-1 py-0.5 transition-colors hover:bg-white/80 dark:hover:bg-slate-900/60"
              >
                <p
                  className={`whitespace-pre-wrap break-words text-xs leading-6 ${
                    hasValue
                      ? 'text-slate-700 dark:text-slate-200'
                      : 'italic text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {hasValue ? field.value : field.emptyText}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
