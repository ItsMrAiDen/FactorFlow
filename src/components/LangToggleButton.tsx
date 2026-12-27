import { Languages } from 'lucide-react';
import { useLang } from '../lib/i18n';

interface LangToggleButtonProps {
  className?: string;
}

export function LangToggleButton({ className = '' }: LangToggleButtonProps) {
  const { lang, toggleLang } = useLang();
  const nextLabel = lang === 'fa' ? 'English' : 'فارسی';
  const ariaLabel = lang === 'fa' ? 'Switch language to English' : 'تغییر زبان به فارسی';

  return (
    <button
      type="button"
      id="lang-toggle-btn"
      onClick={toggleLang}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3 ${className}`}
    >
      <Languages className="h-3.5 w-3.5 text-teal-700" />
      <span>{nextLabel}</span>
    </button>
  );
}
