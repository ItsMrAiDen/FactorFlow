import { Moon, Sun } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { useTheme } from '../lib/theme';

interface ThemeToggleButtonProps {
  className?: string;
  compactOnMobile?: boolean;
}

export function ThemeToggleButton({
  className = '',
  compactOnMobile = false,
}: ThemeToggleButtonProps) {
  const { tr } = useLang();
  const { isDark, toggleTheme } = useTheme();

  const label = isDark
    ? tr('تغییر به حالت روشن', 'Switch to light mode')
    : tr('تغییر به حالت تیره', 'Switch to dark mode');

  return (
    <button
      id="theme-toggle-btn"
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-1.5 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 ${
        compactOnMobile ? 'px-2 sm:px-2.5' : 'px-2.5'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
      )}
      <span className={compactOnMobile ? 'hidden sm:inline' : ''}>
        {isDark ? tr('روشن', 'Light') : tr('تیره', 'Dark')}
      </span>
    </button>
  );
}
