import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLang } from '../lib/i18n';

interface ModalShellProps {
  open: boolean;
  titleId: string;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  maxWidthClass?: string;
  busy?: boolean;
  disableEscape?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Shared accessible modal wrapper with Escape handling, backdrop dismissal,
 * consistent framing, and clean scroll containment on small screens.
 */
export function ModalShell({
  open,
  titleId,
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-lg',
  busy = false,
  disableEscape = false,
  onClose,
  children,
}: ModalShellProps) {
  const { tr } = useLang();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !disableEscape) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, disableEscape, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/55 p-3 dark:bg-slate-950/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className={`my-4 flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900 ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/90 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex min-w-0 items-start gap-3">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-bold text-slate-900 dark:text-slate-100">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label={tr('بستن', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
