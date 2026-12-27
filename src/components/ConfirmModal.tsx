import { AlertTriangle } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { useLang } from '../lib/i18n';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { tr } = useLang();
  const resolvedConfirm = confirmLabel ?? tr('تأیید', 'Confirm');
  const resolvedCancel = cancelLabel ?? tr('انصراف', 'Cancel');
  return (
    <ModalShell
      open={open}
      titleId="confirm-modal-title"
      title={title}
      maxWidthClass="max-w-md"
      busy={busy}
      onClose={onCancel}
      icon={
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            danger ? 'bg-red-50 text-red-600' : 'bg-teal-50 text-teal-700'
          }`}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
      }
    >
      <div className="p-5">
        <p className="text-sm leading-relaxed text-slate-600">{message}</p>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            {busy ? tr('در حال انجام...', 'Processing...') : resolvedConfirm}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
