import { getLang } from './i18n';
import { getJalaliMonthName, isoToJalali } from './jalali';

const faNumberFormatter = new Intl.NumberFormat('fa-IR');
const enNumberFormatter = new Intl.NumberFormat('en-US');

const faYearFormatter = new Intl.NumberFormat('fa-IR', { useGrouping: false });
const enYearFormatter = new Intl.NumberFormat('en-US', { useGrouping: false });

const faWholeFormatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const enWholeFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 1 Iranian Toman = 10 Iranian Rials. Amounts are stored in Toman. */
export const TOMAN_TO_RIAL = 10;

export function formatToman(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safe);
  if (getLang() === 'en') {
    return `${enWholeFormatter.format(rounded)} Toman`;
  }
  return `${faWholeFormatter.format(rounded)} تومان`;
}

export function formatRial(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rials = Math.round(safe * TOMAN_TO_RIAL);
  if (getLang() === 'en') {
    return `${enWholeFormatter.format(rials)} Rial`;
  }
  return `${faWholeFormatter.format(rials)} ریال`;
}

/** Both currencies inline. */
export function formatMoney(amount: number): string {
  return `${formatToman(amount)} (${formatRial(amount)})`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return getLang() === 'en' ? enNumberFormatter.format(safe) : faNumberFormatter.format(safe);
}

export function formatYear(year: number): string {
  const safe = Number.isFinite(year) ? year : 0;
  return getLang() === 'en' ? enYearFormatter.format(safe) : faYearFormatter.format(safe);
}

/** Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to plain ASCII digits. */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return getLang() === 'en'
    ? `${enNumberFormatter.format(safe)}%`
    : `${faNumberFormatter.format(safe)}٪`;
}

export function formatPercentWhole(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe);
  return getLang() === 'en'
    ? `${enNumberFormatter.format(rounded)}%`
    : `${faNumberFormatter.format(rounded)}٪`;
}

/** Amounts are stored as whole Tomans. */
export function roundCurrency(value: number): number {
  return Math.round(value);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISODate(isoDate: string): Date | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateJalali(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoToJalali(isoDate);
  if (parts) {
    if (getLang() === 'en') {
      return `${getJalaliMonthName(parts.jm, 'en')} ${parts.jd}, ${parts.jy}`;
    }
    return `${faNumberFormatter.format(parts.jd)} ${getJalaliMonthName(parts.jm, 'fa')} ${faYearFormatter.format(parts.jy)}`;
  }
  const date = parseISODate(isoDate);
  if (!date) return isoDate;
  return date.toLocaleDateString('fa-IR-u-ca-persian', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateGregorian(isoDate: string): string {
  if (!isoDate) return '—';
  const date = parseISODate(isoDate);
  if (!date) return isoDate;
  return date.toLocaleDateString(getLang() === 'en' ? 'en-US' : 'fa-IR-u-ca-gregory', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '—';
  const jalali = formatDateJalali(isoDate);
  const gregorian = formatDateGregorian(isoDate);
  if (jalali === isoDate && gregorian === isoDate) return isoDate;
  return `${jalali} · ${gregorian}`;
}

export function formatDateTimeShort(isoTimestamp: string): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
  if (getLang() === 'en') {
    const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${formatDateJalali(day)} · ${formatDateGregorian(day)}, ${time}`;
  }
  const time = date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  return `${formatDateJalali(day)}، ساعت ${time} · ${formatDateGregorian(day)}`;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatBytes(bytes: number): string {
  if (getLang() === 'en') {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (!bytes || bytes <= 0) return '۰ کیلوبایت';
  if (bytes < 1024) return `${faNumberFormatter.format(bytes)} بایت`;
  if (bytes < 1024 * 1024) {
    return `${faNumberFormatter.format(Number((bytes / 1024).toFixed(1)))} کیلوبایت`;
  }
  return `${faNumberFormatter.format(Number((bytes / (1024 * 1024)).toFixed(2)))} مگابایت`;
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
