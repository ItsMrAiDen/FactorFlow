import type { AiFactorExtraction, Company, CompanyRole, DepartmentId } from '../types';
import { todayISO } from './format';
import { parseFactorText } from './factorTextParser';
import {
  COSMETICS_KEYWORDS,
  MEDICINE_KEYWORDS,
  normalizeForMatch,
} from './productKeywords';

/** Words that do not identify a company on their own (used when comparing names). */
const LEGAL_WORDS = new Set([
  'شرکت',
  'موسسه',
  'مؤسسه',
  'فروشگاه',
  'سهامی',
  'خاص',
  'عام',
  'محدود',
  'مسئولیت',
  'co',
  'company',
  'ltd',
  'llc',
  'inc',
]);

/** Words too generic to prove two companies are the same on their own. */
const GENERIC_TOKENS = new Set([
  'پخش',
  'دارو',
  'داروی',
  'دارویی',
  'آرایشی',
  'بهداشتی',
  'شرکت',
  'گروه',
  'توزیع',
  'عمده',
  'فروشی',
  'پخشکننده',
  'نمایندگی',
  'تجارت',
  'بازرگانی',
  'سلامت',
  'درمان',
  'طبیعت',
  'زیست',
  'تامین',
  'تأمین',
  'کننده',
]);

/** Lower-cases and unifies Persian/Arabic letters so similar names compare equal. */
export function normalizeCompanyName(name: string): string {
  return normalizeForMatch(name);
}

function companyTokens(normalized: string): string[] {
  const all = normalized.split(' ').filter(Boolean);
  const meaningful = all.filter((t) => !LEGAL_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : all;
}

/** Removes label prefixes and extra spaces from a supplier/company name. */
export function cleanCompanyName(raw: string): string {
  return raw
    .replace(
      /^(?:نام\s*)?(?:تأمین\s*کننده|تامین\s*کننده|فروشنده|شرکت|شخص|supplier|vendor|company|seller)\s*[:：\-–—]\s*/i,
      ''
    )
    .replace(/[«»"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

type CompanyLike = Pick<Company, 'id' | 'name' | 'department'>;

/**
 * Finds the company/person whose name matches the extracted supplier name.
 * Exact (normalized) matches win; otherwise a careful fuzzy match accepts small
 * differences such as "پخش دارو آپکس" vs "پخش داروی آپکس".
 * If `preferDepartment` is given, an exact match in that department is preferred.
 */
export function findMatchingCompany<T extends CompanyLike>(
  companies: T[],
  rawName: string,
  preferDepartment?: DepartmentId
): T | null {
  const norm = normalizeCompanyName(rawName);
  if (!norm) return null;
  const qTokens = companyTokens(norm);
  const qCompact = qTokens.join('');
  if (!qCompact) return null;

  let exactOther: T | null = null;
  let best: { company: T; score: number } | null = null;

  for (const company of companies) {
    const cNorm = normalizeCompanyName(company.name);
    if (!cNorm) continue;
    const cTokens = companyTokens(cNorm);
    const cCompact = cTokens.join('');

    if (cNorm === norm || cCompact === qCompact) {
      if (!preferDepartment || company.department === preferDepartment) return company;
      if (!exactOther) exactOther = company;
      continue;
    }

    // One name's tokens are all contained in the other (e.g. "آپکس" in "پخش داروی آپکس").
    const qHasAllC = cTokens.length > 0 && cTokens.every((t) => qTokens.includes(t));
    const cHasAllQ = qTokens.length > 0 && qTokens.every((t) => cTokens.includes(t));
    if (qHasAllC || cHasAllQ) {
      const matchedTokens = qHasAllC ? cTokens : qTokens;
      const matchedCompact = matchedTokens.join('');
      const allGeneric = matchedTokens.every((t) => GENERIC_TOKENS.has(t));
      const informative = matchedCompact.length >= 4 && !allGeneric;
      if (informative) {
        const smaller = Math.min(qTokens.length, cTokens.length);
        const larger = Math.max(qTokens.length, cTokens.length);
        const score = 0.65 + 0.2 * (smaller / larger);
        if (!best || score > best.score) best = { company, score };
        continue;
      }
    }

    // Compact containment: handles joined/spaced variants such as
    // "پیور گلو" vs "مراقبت شخصی پیورگلو" (single distinctive word, no spaces).
    const shorterCompact = qCompact.length <= cCompact.length ? qCompact : cCompact;
    const longerCompact = qCompact.length <= cCompact.length ? cCompact : qCompact;
    if (
      shorterCompact.length >= 4 &&
      longerCompact.includes(shorterCompact) &&
      !GENERIC_TOKENS.has(shorterCompact)
    ) {
      const score = 0.62 + 0.2 * (shorterCompact.length / longerCompact.length);
      if (!best || score > best.score) best = { company, score };
      continue;
    }

    // Partial overlap: most of both names share at least two meaningful words.
    const common = qTokens.filter((t) => cTokens.includes(t));
    if (common.length >= 2 && !common.every((t) => GENERIC_TOKENS.has(t))) {
      const ratioQ = common.length / qTokens.length;
      const ratioC = common.length / cTokens.length;
      if (ratioQ >= 0.66 && ratioC >= 0.5) {
        const score = 0.45 + (ratioQ + ratioC) / 4;
        if (!best || score > best.score) best = { company, score };
      }
    }
  }

  if (exactOther) return exactOther;
  return best && best.score >= 0.6 ? best.company : null;
}

/** Finds an existing company whose full name appears somewhere inside the raw text. */
export function findCompanyMentionedInText<T extends CompanyLike>(
  companies: T[],
  rawText: string
): T | null {
  const compactText = normalizeCompanyName(rawText).replace(/\s+/g, '');
  if (!compactText) return null;
  let best: { company: T; length: number } | null = null;
  for (const company of companies) {
    const compactName = companyTokens(normalizeCompanyName(company.name)).join('');
    if (compactName.length >= 4 && compactText.includes(compactName)) {
      if (!best || compactName.length > best.length) best = { company, length: compactName.length };
    }
  }
  return best?.company ?? null;
}

/** Picks a sensible default role for a newly created supplier company. */
export function inferCompanyRole(name: string): CompanyRole {
  if (/پخش|توزیع/.test(name)) return 'Distributor';
  if (/عمده/.test(name)) return 'Wholesaler';
  if (/نمایند/.test(name)) return 'Sales Rep';
  return 'Vendor';
}

/** Guesses the department from product/supplier keywords (used without AI). */
export function guessDepartmentFromText(raw: string, fallback: DepartmentId): DepartmentId {
  const text = normalizeCompanyName(raw);
  let cosmetics = 0;
  let medicine = 0;
  for (const keyword of COSMETICS_KEYWORDS) {
    if (text.includes(normalizeCompanyName(keyword))) cosmetics += 1;
  }
  for (const keyword of MEDICINE_KEYWORDS) {
    if (text.includes(normalizeCompanyName(keyword))) medicine += 1;
  }
  if (cosmetics > medicine) return 'cosmetics';
  if (medicine > cosmetics) return 'medicine';
  return fallback;
}

/**
 * Simple local analysis used when Gemini is not configured (or fails).
 * It extracts only the key invoice fields and ignores the rest of the clutter.
 */
export function localExtractFactorText(
  raw: string,
  hintDepartment: DepartmentId,
  companies: CompanyLike[]
): AiFactorExtraction | null {
  const parsed = parseFactorText(raw);
  let matched = parsed.companyName ? findMatchingCompany(companies, parsed.companyName) : null;
  if (!matched) {
    const mentioned = findCompanyMentionedInText(companies, raw);
    if (mentioned) matched = mentioned;
  }
  const companyName = cleanCompanyName(parsed.companyName ?? matched?.name ?? '');
  const items = parsed.items ?? '';
  const hasSignal = Boolean(
    companyName || parsed.factorNumber || parsed.totalAmount !== undefined || items
  );
  if (!hasSignal) return null;

  return {
    department: matched ? matched.department : guessDepartmentFromText(raw, hintDepartment),
    companyName,
    factorNumber: parsed.factorNumber ?? '',
    date: parsed.date ?? todayISO(),
    totalAmount: parsed.totalAmount ?? null,
    items,
    notes: parsed.notes ?? '',
    direction: parsed.direction ?? 'we_owe',
  };
}
