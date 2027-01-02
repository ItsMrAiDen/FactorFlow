import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import {
  getJalaliMonthLength,
  getJalaliMonthName,
  isoToJalali,
  jalaliToISO,
} from '../lib/jalali';
import {
  formatDateGregorian,
  formatDateJalali,
  normalizeDigits,
  todayISO,
} from '../lib/format';
import { useLang } from '../lib/i18n';

interface JalaliDateInputProps {
  id?: string;
  value: string; // Gregorian ISO YYYY-MM-DD (or "" when allowEmpty=true)
  onChange: (isoDate: string) => void;
  required?: boolean;
  highlight?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  /** Automatically focuses and selects the Day input on mount (for rapid factor entry). */
  autoFocusDay?: boolean;
  /** Allows blank value (useful for Date From / Date To filters). */
  allowEmpty?: boolean;
  /** Hides the live preview & toggle footer line when space is tight. */
  hideFooter?: boolean;
}

function onlyDigits(raw: string): string {
  return normalizeDigits(raw).replace(/[^\d]/g, '');
}

/**
 * Directly typeable, lightweight Jalali (Shamsi) date input storing standard
 * Gregorian ISO strings (YYYY-MM-DD). Supports instant numeric typing for
 * Day / Month / Year, auto-select on focus, optional Day auto-focus on modal
 * open, live month name & Gregorian preview, and a 1-click Gregorian toggle.
 */
export function JalaliDateInput({
  id,
  value,
  onChange,
  required = false,
  highlight = false,
  compact = false,
  ariaLabel,
  autoFocusDay = false,
  allowEmpty = false,
  hideFooter = false,
}: JalaliDateInputProps) {
  const { lang, tr } = useLang();
  const [calendarMode, setCalendarMode] = useState<'jalali' | 'gregorian'>('jalali');
  const dayRef = useRef<HTMLInputElement | null>(null);
  const monthRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);
  const isEditingRef = useRef(false);

  const effectiveIso = value || (allowEmpty ? '' : todayISO());
  const parts = useMemo(() => {
    if (!effectiveIso) return null;
    return isoToJalali(effectiveIso);
  }, [effectiveIso]);

  const [dayDraft, setDayDraft] = useState(() => (parts ? String(parts.jd) : ''));
  const [monthDraft, setMonthDraft] = useState(() => (parts ? String(parts.jm) : ''));
  const [yearDraft, setYearDraft] = useState(() => (parts ? String(parts.jy) : ''));

  // Sync local typing drafts whenever value changes externally.
  useEffect(() => {
    if (isEditingRef.current) return;
    setDayDraft(parts ? String(parts.jd) : '');
    setMonthDraft(parts ? String(parts.jm) : '');
    setYearDraft(parts ? String(parts.jy) : '');
  }, [parts?.jy, parts?.jm, parts?.jd, effectiveIso]);

  // Immediately focus and select the Day input when opening Add Factor modal.
  useEffect(() => {
    if (!autoFocusDay || calendarMode !== 'jalali') return;
    const raf = requestAnimationFrame(() => {
      const el = dayRef.current;
      if (!el) return;
      el.focus();
      try {
        el.select();
      } catch {
        // ignore
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [autoFocusDay, calendarMode]);

  const fallbackParts = useMemo(() => parts ?? isoToJalali(todayISO())!, [parts]);
  const draftMonthNum = Number(monthDraft) || fallbackParts.jm;
  const validMonthName =
    draftMonthNum >= 1 && draftMonthNum <= 12
      ? getJalaliMonthName(draftMonthNum, lang === 'en' ? 'en' : 'fa')
      : '';

  const tryCommit = (dStr: string, mStr: string, yStr: string) => {
    if (allowEmpty && !dStr && !mStr && !yStr) {
      onChange('');
      return;
    }
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    if (!Number.isInteger(y) || y < 1300 || y > 1500) return;
    if (!Number.isInteger(m) || m < 1 || m > 12) return;
    const maxDay = getJalaliMonthLength(y, m);
    if (!Number.isInteger(d) || d < 1 || d > maxDay) return;
    const iso = jalaliToISO(y, m, d);
    if (iso) onChange(iso);
  };

  const commitDraftsOnBlur = () => {
    isEditingRef.current = false;
    if (allowEmpty && !dayDraft.trim() && !monthDraft.trim() && !yearDraft.trim()) {
      if (value) onChange('');
      return;
    }
    const base = parts ?? isoToJalali(todayISO())!;
    const rawY = Number(yearDraft);
    const y =
      Number.isInteger(rawY) && rawY >= 1300 && rawY <= 1500
        ? rawY
        : rawY >= 0 && rawY < 100
          ? 1400 + rawY
          : base.jy;
    const rawM = Number(monthDraft);
    const m = Number.isInteger(rawM) && rawM >= 1 && rawM <= 12 ? rawM : base.jm;
    const maxDay = getJalaliMonthLength(y, m);
    const rawD = Number(dayDraft);
    const d = Number.isInteger(rawD) && rawD >= 1 ? Math.min(rawD, maxDay) : Math.min(base.jd, maxDay);

    setDayDraft(String(d));
    setMonthDraft(String(m));
    setYearDraft(String(y));

    const iso = jalaliToISO(y, m, d);
    if (iso && iso !== value) onChange(iso);
  };

  const controlBase = `w-full rounded-lg border text-center font-semibold tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 ${
    compact ? 'px-1.5 py-1.5 text-xs' : 'px-2 py-2 text-sm'
  } ${highlight ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'}`;

  const subLabelCls = 'block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5';

  return (
    <div className="space-y-1">
      {calendarMode === 'jalali' ? (
        <div
          id={id}
          role="group"
          aria-label={ariaLabel ?? tr('انتخاب تاریخ شمسی', 'Jalali date input')}
          className={`grid gap-1.5 ${
            compact ? 'grid-cols-[0.85fr_0.95fr_1.15fr]' : 'grid-cols-[0.9fr_1fr_1.2fr]'
          }`}
        >
          {/* Day */}
          <label className="block">
            {!compact && <span className={subLabelCls}>{tr('روز', 'Day')}</span>}
            <input
              ref={dayRef}
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={2}
              required={required}
              placeholder={tr('روز', 'DD')}
              aria-label={tr('روز', 'Day')}
              value={dayDraft}
              onFocus={(e) => {
                isEditingRef.current = true;
                e.target.select();
              }}
              onChange={(e) => {
                const next = onlyDigits(e.target.value).slice(0, 2);
                setDayDraft(next);
                tryCommit(next, monthDraft || String(fallbackParts.jm), yearDraft || String(fallbackParts.jy));
              }}
              onBlur={commitDraftsOnBlur}
              className={controlBase}
            />
          </label>

          {/* Month */}
          <label className="block">
            {!compact && (
              <span className={`${subLabelCls} truncate`}>
                {tr('ماه', 'Month')}
                {validMonthName ? ` · ${validMonthName}` : ''}
              </span>
            )}
            <input
              ref={monthRef}
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={2}
              required={required}
              placeholder={tr('ماه', 'MM')}
              aria-label={tr('ماه', 'Month')}
              value={monthDraft}
              onFocus={(e) => {
                isEditingRef.current = true;
                e.target.select();
              }}
              onChange={(e) => {
                const next = onlyDigits(e.target.value).slice(0, 2);
                setMonthDraft(next);
                tryCommit(dayDraft || String(fallbackParts.jd), next, yearDraft || String(fallbackParts.jy));
              }}
              onBlur={commitDraftsOnBlur}
              className={controlBase}
            />
          </label>

          {/* Year */}
          <label className="block">
            {!compact && <span className={subLabelCls}>{tr('سال', 'Year')}</span>}
            <input
              ref={yearRef}
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={4}
              required={required}
              placeholder={tr('۱۴۰۵', 'YYYY')}
              aria-label={tr('سال', 'Year')}
              value={yearDraft}
              onFocus={(e) => {
                isEditingRef.current = true;
                e.target.select();
              }}
              onChange={(e) => {
                const next = onlyDigits(e.target.value).slice(0, 4);
                setYearDraft(next);
                tryCommit(dayDraft || String(fallbackParts.jd), monthDraft || String(fallbackParts.jm), next);
              }}
              onBlur={commitDraftsOnBlur}
              className={controlBase}
            />
          </label>
        </div>
      ) : (
        <input
          id={id}
          type="date"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 sm:text-sm ${
            highlight ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
          }`}
        />
      )}

      {!hideFooter && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 truncate tabular-nums">
            <CalendarDays className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            {effectiveIso
              ? calendarMode === 'jalali'
                ? `${compact && validMonthName ? `${validMonthName} · ` : ''}${tr('میلادی:', 'Greg:')} ${formatDateGregorian(effectiveIso)}`
                : `${tr('شمسی:', 'Jalali:')} ${formatDateJalali(effectiveIso)}`
              : tr('همه تاریخ‌ها', 'Any date')}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {allowEmpty && value && (
              <button
                type="button"
                onClick={() => {
                  isEditingRef.current = false;
                  setDayDraft('');
                  setMonthDraft('');
                  setYearDraft('');
                  onChange('');
                }}
                className="inline-flex items-center gap-0.5 font-medium text-red-600 hover:underline dark:text-red-400"
              >
                <X className="h-3 w-3" />
                <span>{tr('پاک', 'Clear')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                isEditingRef.current = false;
                onChange(todayISO());
              }}
              className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              {tr('امروز', 'Today')}
            </button>
            <button
              type="button"
              onClick={() =>
                setCalendarMode((prev) => (prev === 'jalali' ? 'gregorian' : 'jalali'))
              }
              className="font-medium text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
            >
              {calendarMode === 'jalali' ? tr('میلادی', 'Gregorian') : tr('شمسی', 'Jalali')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
