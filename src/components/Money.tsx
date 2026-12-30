import { formatRial, formatToman } from '../lib/format';
import { useLang } from '../lib/i18n';

interface MoneyProps {
  amount: number;
  /** Classes applied to the primary Toman line (color, size, weight). */
  className?: string;
  /** Classes applied to the secondary Rial line. */
  rialClassName?: string;
}

/**
 * Displays an amount in both Iranian Toman (primary) and Rial (secondary).
 * Amounts are stored in Toman; Rial is derived (1 Toman = 10 Rial).
 */
export function Money({
  amount,
  className = '',
  rialClassName = 'text-slate-500 dark:text-slate-400',
}: MoneyProps) {
  useLang();
  return (
    <span className="inline-block leading-tight">
      <span className={`block ${className}`}>{formatToman(amount)}</span>
      <span className={`block text-[11px] font-normal tabular-nums ${rialClassName}`}>
        {formatRial(amount)}
      </span>
    </span>
  );
}
