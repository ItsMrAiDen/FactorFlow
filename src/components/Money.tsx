import { useCurrency } from '../lib/currency';
import { useLang } from '../lib/i18n';

interface MoneyProps {
  amount: number;
  /** Classes applied to the primary currency line (color, size, weight). */
  className?: string;
  /** Classes applied to the secondary currency line. */
  rialClassName?: string;
}

/**
 * Displays an amount in both Iranian Toman and Rial, dynamically swapping which
 * unit is primary based on the user's header Toman ↔ Rial toggle.
 * Amounts are stored in Toman; Rial is derived (1 Toman = 10 Rial).
 */
export function Money({
  amount,
  className = '',
  rialClassName = 'text-slate-500 dark:text-slate-400',
}: MoneyProps) {
  useLang();
  const { formatPrimary, formatSecondary } = useCurrency();
  return (
    <span className="inline-block leading-tight">
      <span className={`block ${className}`}>{formatPrimary(amount)}</span>
      <span className={`block text-[11px] font-normal tabular-nums ${rialClassName}`}>
        {formatSecondary(amount)}
      </span>
    </span>
  );
}
