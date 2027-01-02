import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Circle,
  MessageSquarePlus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { StorageMode, SuggestionItem } from '../types';
import { formatDateTimeShort, formatNumber } from '../lib/format';
import { useLang } from '../lib/i18n';

interface SuggestionBoxProps {
  suggestions: SuggestionItem[];
  storageMode: StorageMode;
  onAdd: (text: string) => void | Promise<void>;
  onToggleDone: (id: string) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}

/**
 * Floating suggestion/feedback box pinned at the bottom-right corner so users
 * can write feature requests and notes directly into their account for the
 * developer to inspect later.
 */
export function SuggestionBox({
  suggestions,
  storageMode,
  onAdd,
  onToggleDone,
  onDelete,
}: SuggestionBoxProps) {
  const { tr } = useLang();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openCount = suggestions.filter((s) => s.status === 'open').length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAdd(trimmed);
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tr('صندوق پیشنهادات و یادداشت', 'Suggestions & Notes')}
          className="inline-flex items-center gap-2 rounded-full border border-teal-700/20 bg-teal-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:border-teal-500/30 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-slate-950"
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">{tr('پیشنهادات', 'Suggestions')}</span>
          {openCount > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
              {formatNumber(openCount)}
            </span>
          )}
        </button>
      ) : (
        <section
          aria-label={tr('صندوق پیشنهادات و درخواست امکانات', 'Suggestions & Feature Requests')}
          className="flex max-h-[75vh] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tr('صندوق پیشنهادات و یادداشت‌ها', 'Suggestions & Notes')}
                </h2>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {storageMode === 'cloud'
                  ? tr(
                      'در حساب شما ذخیره و همگام می‌شود تا برنامه‌نویس بخواند و اضافه کند.',
                      'Saved & synced to your account for the developer to read and build.'
                    )
                  : tr(
                      'روی این دستگاه ذخیره می‌شود (برای همگام‌سازی ابری وارد حساب شوید).',
                      'Saved on this device (sign in to sync across devices).'
                    )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={tr('بستن صندوق پیشنهادات', 'Close suggestions')}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="border-b border-slate-200 p-3 dark:border-slate-800">
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit(e as unknown as FormEvent);
                }
              }}
              placeholder={tr(
                'مثلاً: امکان جستجوی بهتر یا فیلد جدید در فاکتور اضافه شود...',
                'e.g. Add a new field, tweak a chart, or report something to improve...'
              )}
              className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                {tr('Ctrl+Enter برای ارسال سریع', 'Ctrl+Enter to send')}
              </span>
              <button
                type="submit"
                disabled={!draft.trim() || submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{tr('ثبت یادداشت', 'Send Note')}</span>
              </button>
            </div>
          </form>

          <div className="flex-1 overflow-y-auto p-3">
            {suggestions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                {tr(
                  'هنوز پیشنهادی ثبت نشده است. ایده یا ایرادی دیدید همین‌جا بنویسید.',
                  'No notes yet. Jot down any feature idea or issue right here.'
                )}
              </p>
            ) : (
              <ul className="space-y-2">
                {suggestions.map((item) => {
                  const isDone = item.status === 'done';
                  return (
                    <li
                      key={item.id}
                      className={`rounded-xl border p-2.5 text-xs transition-colors ${
                        isDone
                          ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => void onToggleDone(item.id)}
                          aria-label={
                            isDone
                              ? tr('برگرداندن به حالت باز', 'Mark as open')
                              : tr('علامت‌زدن به‌عنوان انجام‌شده', 'Mark as done')
                          }
                          title={
                            isDone
                              ? tr('انجام شده — کلیک برای بازکردن مجدد', 'Done — click to reopen')
                              : tr('باز — کلیک برای انجام‌شده', 'Open — click to mark done')
                          }
                          className={`mt-0.5 shrink-0 ${
                            isDone
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`whitespace-pre-wrap break-words leading-relaxed ${
                              isDone
                                ? 'text-slate-500 line-through dark:text-slate-400'
                                : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {item.text}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400 dark:text-slate-500">
                            <span>{formatDateTimeShort(item.createdAt)}</span>
                            <button
                              type="button"
                              onClick={() => void onDelete(item.id)}
                              aria-label={tr('حذف یادداشت', 'Delete note')}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
