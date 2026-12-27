import type { FactorDirection } from '../types';
import { normalizeDigits } from './format';
import { jalaliToISO } from './jalali';
import { guessProductLines } from './productKeywords';
import { getLang, type AppLang } from './i18n';

export interface ParsedFactorText {
  /** Printed invoice number found in the text. */
  factorNumber?: string;
  /** Gregorian ISO date (YYYY-MM-DD), converted from Jalali if needed. */
  date?: string;
  /** Total amount in Tomans (Rial amounts are divided by 10). */
  totalAmount?: number;
  items?: string;
  companyName?: string;
  notes?: string;
  direction?: FactorDirection;
}

export const PARSED_FIELD_LABELS: Record<keyof ParsedFactorText, string> = {
  factorNumber: 'شماره فاکتور',
  date: 'تاریخ',
  totalAmount: 'مبلغ کل',
  items: 'اقلام',
  companyName: 'تأمین‌کننده',
  notes: 'یادداشت',
  direction: 'جهت فاکتور',
};

const PARSED_FIELD_LABELS_EN: Record<keyof ParsedFactorText, string> = {
  factorNumber: 'Factor Number',
  date: 'Date',
  totalAmount: 'Total Amount',
  items: 'Items',
  companyName: 'Supplier',
  notes: 'Notes',
  direction: 'Direction',
};

export function getParsedFieldLabel(
  field: keyof ParsedFactorText,
  lang: AppLang = getLang()
): string {
  return lang === 'en' ? PARSED_FIELD_LABELS_EN[field] : PARSED_FIELD_LABELS[field];
}

const Z = '[\\s\\u200c]*';

const L = {
  factorNumber: `(?:شماره${Z}(?:فاکتور|صورتحساب|رسید|فیش)|(?:فاکتور|صورتحساب|invoice|factor|inv\\.?)${Z}(?:شماره|no\\.?|number|#)?|رسید|فیش|receipt)`,
  date: `(?:تاریخ(?:${Z}فاکتور)?|date)`,
  totalAmount: `(?:مبلغ${Z}کل(?:${Z}فاکتور)?|جمع${Z}کل(?:${Z}فاکتور)?|مبلغ${Z}قابل${Z}پرداخت|مبلغ|جمع|grand${Z}total|total${Z}amount|total|amount)`,
  items: `(?:اقلام(?:${Z}خریداری${Z}شده)?|محصولات(?:${Z}خریداری${Z}شده)?|کالاها|شرح${Z}کالا(?:ها)?|شرح${Z}اقلام|items?|description)`,
  companyName: `(?:تأمین${Z}کننده|تامین${Z}کننده|فروشنده|شرکت|supplier|vendor|company)`,
  notes: `(?:یادداشت(?:ها)?|توضیحات|توضیح|notes?)`,
  direction: `(?:جهت(?:${Z}فاکتور)?|نوع(?:${Z}فاکتور)?)`,
};

const ALL_LABELS = Object.values(L);

const JALALI_MONTHS: Record<string, number> = {
  فروردین: 1,
  اردیبهشت: 2,
  خرداد: 3,
  تیر: 4,
  مرداد: 5,
  شهریور: 6,
  مهر: 7,
  آبان: 8,
  آذر: 9,
  دی: 10,
  بهمن: 11,
  اسفند: 12,
};

const JALALI_MONTH_PATTERN = Object.keys(JALALI_MONTHS).join('|');

const AMOUNT_LABEL = L.totalAmount;
const NUMBER_PATTERN = '(\\d[\\d,\\u066c]*(?:\\.\\d+)?)';
const UNIT_PATTERN = '(تومان|ریال|toman|rial|irr|irt)';

function normalizeText(raw: string): string {
  return normalizeDigits(raw)
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\r\n?/g, '\n');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Converts ASCII digits back to Persian digits for display in free-text fields. */
function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

function gregorianISO(y: number, m: number, d: number): string | undefined {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return undefined;
  }
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** Finds the first valid date inside a piece of text (Gregorian or Jalali). */
function parseDateChunk(chunk: string): string | undefined {
  const numeric = /(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})/g;
  let m: RegExpExecArray | null;
  while ((m = numeric.exec(chunk))) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (y >= 1900) {
      const iso = gregorianISO(y, mo, d);
      if (iso) return iso;
    } else if (y >= 1200 && y <= 1599) {
      const iso = jalaliToISO(y, mo, d);
      if (iso) return iso;
    }
  }
  const named = new RegExp(
    `(\\d{1,2})${Z}(?:ماه${Z})?(${JALALI_MONTH_PATTERN})${Z}(\\d{4})`
  ).exec(chunk);
  if (named) {
    const iso = jalaliToISO(Number(named[3]), JALALI_MONTHS[named[2]], Number(named[1]));
    if (iso) return iso;
  }
  return undefined;
}

function extractDate(text: string): string | undefined {
  const labeled = new RegExp(`${L.date}[ \\t]*[:：]?[ \\t]*([^\\n]{1,80})`, 'i').exec(text);
  if (labeled) {
    const iso = parseDateChunk(labeled[1]);
    if (iso) return iso;
  }
  return parseDateChunk(text);
}

function toToman(rawNumber: string, unit?: string): number | undefined {
  const amount = Number(rawNumber.replace(/[,\u066c]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const u = (unit || '').toLowerCase();
  const toman = u === 'ریال' || u === 'rial' || u === 'irr' ? amount / 10 : amount;
  const rounded = Math.round(toman);
  return rounded > 0 ? rounded : undefined;
}

function extractTotalAmount(text: string): number | undefined {
  // 1) Amount right after a "مبلغ / جمع کل / total" label on the same line.
  const labelRe = new RegExp(
    `${AMOUNT_LABEL}(?:[ \\t]*[:：][ \\t]*|[ \\t]+)([^\\n]{0,100})`,
    'i'
  );
  const labelMatch = labelRe.exec(text);
  if (labelMatch) {
    const amountRe = new RegExp(`${NUMBER_PATTERN}[ \\t]*${UNIT_PATTERN}?`, 'i');
    const amountMatch = amountRe.exec(labelMatch[1]);
    if (amountMatch) {
      const value = toToman(amountMatch[1], amountMatch[2]);
      if (value !== undefined) return value;
    }
  }
  // 2) Fallback: the largest number that carries a currency unit anywhere.
  const unitRe = new RegExp(`${NUMBER_PATTERN}[ \\t]*${UNIT_PATTERN}`, 'gi');
  let best: number | undefined;
  let m: RegExpExecArray | null;
  while ((m = unitRe.exec(text))) {
    const value = toToman(m[1], m[2]);
    if (value !== undefined && (best === undefined || value > best)) best = value;
  }
  return best;
}

/**
 * Reads the value that follows a label. The value ends at the end of the line
 * (or a blank line), or right before the next known label.
 */
function extractLabeledValue(
  text: string,
  labelSource: string,
  stopSources: string[],
  allowMultiline: boolean
): string | undefined {
  const labelRe = new RegExp(`(?:${labelSource})[ \\t]*[:：]?[ \\t]*`, 'i');
  const m = labelRe.exec(text);
  if (!m) return undefined;
  let rest = text.slice(m.index + m[0].length);
  if (!allowMultiline) {
    const nl = rest.indexOf('\n');
    if (nl >= 0) rest = rest.slice(0, nl);
  }
  const inlineStop = new RegExp(`[ \\t]+(?:${stopSources.join('|')})[ \\t]*[:：]`, 'i');
  const inlineMatch = inlineStop.exec(rest);
  if (inlineMatch) rest = rest.slice(0, inlineMatch.index);
  if (allowMultiline) {
    const lineStop = new RegExp(
      `\\n[ \\t]*(?:${stopSources.join('|')})(?![\\p{L}\\p{N}])`,
      'iu'
    );
    const lineMatch = lineStop.exec(rest);
    if (lineMatch) rest = rest.slice(0, lineMatch.index);
    const blank = /\n[ \t]*\n/.exec(rest);
    if (blank) rest = rest.slice(0, blank.index);
  }
  return rest;
}

function firstLine(value: string): string {
  const nl = value.indexOf('\n');
  return (nl >= 0 ? value.slice(0, nl) : value).trim();
}

function extractFactorNumber(text: string): string | undefined {
  const re = new RegExp(
    `(?:${L.factorNumber})[ \\t]*[:：#\\-–—]?[ \\t]*([A-Za-z0-9][A-Za-z0-9\\-\\/_]{0,29})`,
    'i'
  );
  const m = re.exec(text);
  if (!m) return undefined;
  const value = m[1].replace(/[\\/_]+$/, '');
  if (!/\d/.test(value)) return undefined;
  // Never mistake a bare date (e.g. "فاکتور ۱۴۰۵/۰۱/۰۱") for an invoice number.
  if (/^\d{4}[/\-]\d{1,2}[/\-]\d{1,2}$/.test(value)) return undefined;
  return value;
}

function extractItems(text: string): string | undefined {
  const raw = extractLabeledValue(text, L.items, ALL_LABELS, true);
  if (!raw) return undefined;
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line
        .replace(/^[-–—•*·▪◦]+\s*/, '')
        .replace(/^\d{1,3}[.)\-]\s+/, '')
        .trim()
    )
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  // When items start on the label line itself, only that line is kept so that
  // closing lines of the text (e.g. "ممنون") are not pulled into the items.
  const kept = raw.trimStart().startsWith('\n') || raw.startsWith('\n') ? lines : lines.slice(0, 1);
  return toPersianDigits(kept.join('، ').slice(0, 1000));
}

const COMPANY_STOP_WORDS = '(?:مبلغ|جمع|تاریخ|شماره|اقلام|محصولات|یادداشت|توضیحات|تلفن|آدرس)';

function extractCompanyName(text: string): string | undefined {
  const raw = extractLabeledValue(text, L.companyName, ALL_LABELS, false);
  if (!raw) return undefined;
  const value = firstLine(raw)
    .split(new RegExp(`\\s+(?=${COMPANY_STOP_WORDS}(?:\\s|$|[:：]))`, 'u'))[0]
    .replace(/[،,;؛]+$/, '')
    .trim();
  if (value.length < 2) return undefined;
  return toPersianDigits(value.slice(0, 120));
}

function extractNotes(text: string): string | undefined {
  const raw = extractLabeledValue(text, L.notes, ALL_LABELS, true);
  if (!raw) return undefined;
  const value = raw
    .split('\n')
    .map((line) => line.trim().replace(/^[-–—•*·]\s*/, ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  return value ? toPersianDigits(value.slice(0, 300)) : undefined;
}

function extractDirection(text: string): FactorDirection | undefined {
  const re = new RegExp(
    `${L.direction}[ \\t]*[:：]?[ \\t]*(پرداختنی|دریافتنی|ما${Z}بدهکاریم|آن${Z}ها${Z}بدهکاریم|آن${Z}ها${Z}بدهکارند|we${Z}owe|they${Z}owe)`,
    'i'
  );
  const m = re.exec(text);
  if (!m) return undefined;
  return /دریافتنی|they|بدهکارند/i.test(m[1]) ? 'they_owe' : 'we_owe';
}

/**
 * Extracts factor fields from pasted/typed invoice text.
 * Understands Persian and English labels, Persian digits, Jalali and Gregorian
 * dates, and Toman/Rial amounts (Rial is converted to Toman).
 */
export function parseFactorText(raw: string): ParsedFactorText {
  const text = normalizeText(raw).trim();
  if (!text) return {};

  const result: ParsedFactorText = {};
  const factorNumber = extractFactorNumber(text);
  if (factorNumber) result.factorNumber = factorNumber;
  const date = extractDate(text);
  if (date) result.date = date;
  const totalAmount = extractTotalAmount(text);
  if (totalAmount !== undefined) result.totalAmount = totalAmount;
  const companyName = extractCompanyName(text);
  if (companyName) result.companyName = companyName;
  // When products are not behind an "اقلام:" label, try to pick the product
  // lines out of the clutter (only meaningful lines, skipping totals/greetings).
  const items = extractItems(text) ?? (guessProductLines(text, companyName ?? '') || undefined);
  if (items) result.items = items;
  const notes = extractNotes(text);
  if (notes) result.notes = notes;
  const direction = extractDirection(text);
  if (direction) result.direction = direction;
  return result;
}
