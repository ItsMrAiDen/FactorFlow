import { useRef, type ChangeEvent } from 'react';
import { useCurrency } from '../lib/currency';
import {
  formatRial,
  formatToman,
  normalizeDigits,
  TOMAN_TO_RIAL,
} from '../lib/format';
import { useLang } from '../lib/i18n';

interface AmountInputProps {
  id?: string;
  /** Numeric value as a raw string in Tomans (e.g. "1250000" or ""). */
  value: string;
  /** Called with raw ASCII integer string in Tomans (or "" when empty). */
  onChange: (tomanValue: string) => void;
  placeholder?: string;
  required?: boolean;
  highlight?: boolean;
  compact?: boolean;
  className?: string;
  hideEquivalent?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  /** Optional override for unit label in placeholder/equivalent (defaults to active CurrencyProvider unit). */
  autoSelectOnFocus?: boolean;
}

function addCommas(rawDigits: string): string {
  if (!rawDigits) return '';
  const stripped = rawDigits.replace(/^0+(?=\d)/, '');
  return stripped.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function extractRawDigits(input: string): string {
  return normalizeDigits(input).replace(/[^\d]/g, '');
}

/**
 * Formats live integer amounts with 3-by-3 comma separators as the user types,
 * normalizes Persian/Arabic digits, preserves caret position cleanly, and
 * converts automatically between the active display/input unit (Toman or Rial)
 * and the underlying stored Toman string.
 */
export function AmountInput({
  id,
  value,
  onChange,
  placeholder,
  required = false,
  highlight = false,
  compact = false,
  className = '',
  hideEquivalent = false,
  ariaLabel,
  disabled = false,
  autoSelectOnFocus = true,
}: AmountInputProps) {
  const { tr } = useLang();
  const { isRial } = useCurrency();
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Convert stored Toman string -> display digits in active input unit.
  const rawStoredDigits = extractRawDigits(value);
  const storedTomanNum = rawStoredDigits ? Number(rawStoredDigits) : NaN;
  const displayRawDigits =
    rawStoredDigits && Number.isFinite(storedTomanNum)
      ? isRial
        ? String(Math.round(storedTomanNum * TOMAN_TO_RIAL))
        : rawStoredDigits.replace(/^0+(?=\d)/, '')
      : '';
  const displayFormatted = addCommas(displayRawDigits);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const rawText = el.value;
    const caretPos = el.selectionStart ?? rawText.length;

    // Count how many digits appear before the caret in the edited text.
    const digitsBeforeCaret = extractRawDigits(rawText.slice(0, caretPos)).length;
    const nextDigits = extractRawDigits(rawText);

    if (!nextDigits) {
      onChange('');
      return;
    }

    const parsedInput = Number(nextDigits);
    if (!Number.isFinite(parsedInput)) return;

    // Convert typed input back to whole Tomans for internal storage.
    const nextToman = isRial ? Math.round(parsedInput / TOMAN_TO_RIAL) : Math.round(parsedInput);
    onChange(nextToman === 0 && parsedInput === 0 ? '0' : String(nextToman));

    // Restore caret after React formats commas on the next frame.
    const formatted = addCommas(nextDigits);
    requestAnimationFrame(() => {
      const targetEl = inputRef.current;
      if (!targetEl || document.activeElement !== targetEl) return;
      let count = 0;
      let nextPos = formatted.length;
      for (let i = 0; i < formatted.length; i += 1) {
        if (formatted[i] !== ',') count += 1;
        if (count >= digitsBeforeCaret) {
          nextPos = i + 1;
          break;
        }
      }
      if (digitsBeforeCaret === 0) nextPos = 0;
      try {
        targetEl.setSelectionRange(nextPos, nextPos);
      } catch {
        // ignore
      }
    });
  };

  const hasValidAmount = Number.isFinite(storedTomanNum) && rawStoredDigits.length > 0;
  const unitLabel = isRial ? tr('ریال', 'Rial') : tr('تومان', 'Toman');

  return (
    <div className={hideEquivalent ? '' : 'space-y-1'}>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          value={displayFormatted}
          onChange={handleChange}
          onFocus={(e) => {
            if (autoSelectOnFocus && e.target.value) {
              requestAnimationFrame(() => {
                try {
                  e.target.select();
                } catch {
                  // ignore
                }
              });
            }
          }}
          placeholder={placeholder ?? (isRial ? '0' : '0')}
          className={`w-full rounded-lg border tabular-nums text-start text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 ${
            compact ? 'py-1.5 pe-14 ps-2.5 text-sm font-semibold' : 'py-2 pe-16 ps-3 text-sm font-semibold'
          } ${
            highlight
              ? 'ai-filled'
              : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
          } ${className}`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-bold ${
            compact ? 'end-1.5' : 'end-2'
          } ${
            isRial
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              : 'bg-teal-50 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300'
          }`}
        >
          {unitLabel}
        </span>
      </div>

      {!hideEquivalent && hasValidAmount && (
        <p className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
          {isRial
            ? `${tr('معادل تومانی:', 'In Toman:')} ${formatToman(storedTomanNum)}`
            : `${tr('معادل ریالی:', 'In Rial:')} ${formatRial(storedTomanNum)}`}
        </p>
      )}
    </div>
  );
}
