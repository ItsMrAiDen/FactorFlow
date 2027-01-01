import { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import {
  getJalaliMonthLength,
  getJalaliMonthName,
  isoToJalali,
  jalaliToISO,
} from '../lib/jalali';
import { formatDateGregorian, formatDateJalali, formatNumber, todayISO } from '../lib/format';
import { useLang } from '../lib/i18n';

interface JalaliDateInputProps {
  id?: string;
  value: string; // Gregorian ISO YYYY-MM-DD
  onChange: (isoDate: string) => void;
  required?: boolean;
  highlight?: boolean;
  compact?: boolean;
  ariaLabel?: string;
}

/**
 * Lightweight, dependency-free Jalali (Shamsi) date picker that stores standard
 * Gregorian ISO strings (YYYY-MM-DD) under the hood, with a 1-click toggle to
 * Gregorian native input and live dual-calendar preview underneath.
 */
export function JalaliDateInput({
  id,
  value,
  onChange,
  required = false,
  highlight = false,
  compact = false,
  ariaLabel,
}: JalaliDateInputProps) {
  const { lang, isFa, tr } = useLang();
  const [calendarMode, setCalendarMode] = useState<'jalali' | 'gregorian'>('jalali');

  const fallbackIso = value || todayISO();
  const parts = useMemo(() => isoToJalali(fallbackIso) ?? isoToJalali(todayISO())!, [fallbackIso]);
  const todayParts = useMemo(() => isoToJalali(todayISO())!, []);

  const years = useMemo(() => {
    const list: number[] = [];
    const minY = Math.min(todayParts.jy - 10, parts.jy - 1);
    const maxY = Math.max(todayParts.jy + 2, parts.jy + 1);
    for (let y = maxY; y >= minY; y -= 1) list.push(y);
    return list;
  }, [todayParts.jy, parts.jy]);

  const maxDay = getJalaliMonthLength(parts.jy, parts.jm);
  const days = useMemo(() => {
    const list: number[] = [];
    for (let d = 1; d <= maxDay; d += 1) list.push(d);
    return list;
  }, [maxDay]);

  const handleJalaliChange = (nextY: number, nextM: number, nextD: number) => {
    const clampedDay = Math.min(nextD, getJalaliMonthLength(nextY, nextM));
    const iso = jalaliToISO(nextY, nextM, clampedDay);
    if (iso) onChange(iso);
  };

  const controlBase = `rounded-lg border text-slate-900 focus:border-teal-600 focus:outline-none dark:text-slate-100 dark:focus:border-teal-500 ${
    compact ? 'px-1.5 py-1.5 text-xs' : 'px-2 py-2 text-xs sm:text-sm'
  } ${highlight ? 'ai-filled' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'}`;

  return (
    <div className="space-y-1">
      {calendarMode === 'jalali' ? (
        <div
          id={id}
          role="group"
          aria-label={ariaLabel ?? tr('انتخاب تاریخ شمسی', 'Jalali date picker')}
          className={`grid gap-1.5 ${compact ? 'grid-cols-[0.8fr_1.35fr_0.95fr]' : 'grid-cols-[0.85fr_1.4fr_1fr]'}`}
        >
          {/* Day */}
          <select
            aria-label={tr('روز', 'Day')}
            required={required}
            value={Math.min(parts.jd, maxDay)}
            onChange={(e) => handleJalaliChange(parts.jy, parts.jm, Number(e.target.value))}
            className={`${controlBase} tabular-nums`}
          >
            {days.map((d) => (
              <option key={d} value={d}>
                {formatNumber(d)}
              </option>
            ))}
          </select>

          {/* Month */}
          <select
            aria-label={tr('ماه', 'Month')}
            required={required}
            value={parts.jm}
            onChange={(e) => handleJalaliChange(parts.jy, Number(e.target.value), parts.jd)}
            className={controlBase}
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                {isFa
                  ? `${formatNumber(m)} - ${getJalaliMonthName(m, 'fa')}`
                  : `${String(m).padStart(2, '0')} · ${getJalaliMonthName(m, 'en')}`}
              </option>
            ))}
          </select>

          {/* Year */}
          <select
            aria-label={tr('سال', 'Year')}
            required={required}
            value={parts.jy}
            onChange={(e) => handleJalaliChange(Number(e.target.value), parts.jm, parts.jd)}
            className={`${controlBase} tabular-nums`}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {lang === 'en' ? y : y.toLocaleString('fa-IR', { useGrouping: false })}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input
          id={id}
          type="date"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full ${controlBase}`}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1 truncate tabular-nums">
          <CalendarDays className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
          {calendarMode === 'jalali'
            ? `${tr('میلادی:', 'Greg:')} ${formatDateGregorian(fallbackIso)}`
            : `${tr('شمسی:', 'Jalali:')} ${formatDateJalali(fallbackIso)}`}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(todayISO())}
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
    </div>
  );
}
