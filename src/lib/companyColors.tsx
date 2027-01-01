import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Company, DepartmentId } from '../types';

export interface CompanyColorTheme {
  id: string;
  dot: string;
  bar: string;
  pill: string;
  pillActive: string;
  cardBorder: string;
  chipActive: string;
}

const MEDICINE_PALETTE: CompanyColorTheme[] = [
  {
    id: 'med-teal',
    dot: 'bg-teal-500 dark:bg-teal-400',
    bar: 'bg-teal-600 dark:bg-teal-400',
    pill: 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-600/80 dark:bg-teal-950/75 dark:text-teal-200 dark:hover:bg-teal-900/80',
    pillActive:
      'border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-600 dark:text-white',
    cardBorder: 'border-s-teal-500 dark:border-s-teal-400',
    chipActive: 'border-teal-700 bg-teal-700 text-white dark:border-teal-400 dark:bg-teal-600',
  },
  {
    id: 'med-lime',
    dot: 'bg-lime-500 dark:bg-lime-400',
    bar: 'bg-lime-600 dark:bg-lime-400',
    pill: 'border-lime-300 bg-lime-50 text-lime-900 hover:bg-lime-100 dark:border-lime-600/80 dark:bg-lime-950/75 dark:text-lime-200 dark:hover:bg-lime-900/80',
    pillActive:
      'border-lime-700 bg-lime-700 text-white dark:border-lime-400 dark:bg-lime-600 dark:text-white',
    cardBorder: 'border-s-lime-500 dark:border-s-lime-400',
    chipActive: 'border-lime-700 bg-lime-700 text-white dark:border-lime-400 dark:bg-lime-600',
  },
  {
    id: 'med-emerald',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    pill: 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-600/80 dark:bg-emerald-950/75 dark:text-emerald-200 dark:hover:bg-emerald-900/80',
    pillActive:
      'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-600 dark:text-white',
    cardBorder: 'border-s-emerald-500 dark:border-s-emerald-400',
    chipActive:
      'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-600',
  },
  {
    id: 'med-forest',
    dot: 'bg-green-700 dark:bg-green-500',
    bar: 'bg-green-800 dark:bg-green-500',
    pill: 'border-green-400 bg-green-100 text-green-950 hover:bg-green-200/80 dark:border-green-700 dark:bg-green-950/90 dark:text-green-200 dark:hover:bg-green-900/85',
    pillActive:
      'border-green-800 bg-green-800 text-white dark:border-green-500 dark:bg-green-700 dark:text-white',
    cardBorder: 'border-s-green-700 dark:border-s-green-500',
    chipActive: 'border-green-800 bg-green-800 text-white dark:border-green-500 dark:bg-green-700',
  },
  {
    id: 'med-cyan',
    dot: 'bg-cyan-500 dark:bg-cyan-400',
    bar: 'bg-cyan-600 dark:bg-cyan-400',
    pill: 'border-cyan-300 bg-cyan-50 text-cyan-900 hover:bg-cyan-100 dark:border-cyan-600/80 dark:bg-cyan-950/75 dark:text-cyan-200 dark:hover:bg-cyan-900/80',
    pillActive:
      'border-cyan-700 bg-cyan-700 text-white dark:border-cyan-400 dark:bg-cyan-600 dark:text-white',
    cardBorder: 'border-s-cyan-500 dark:border-s-cyan-400',
    chipActive: 'border-cyan-700 bg-cyan-700 text-white dark:border-cyan-400 dark:bg-cyan-600',
  },
  {
    id: 'med-green',
    dot: 'bg-green-500 dark:bg-green-300',
    bar: 'bg-green-600 dark:bg-green-300',
    pill: 'border-green-300 bg-green-50 text-green-900 hover:bg-green-100 dark:border-green-500/75 dark:bg-green-900/50 dark:text-green-100 dark:hover:bg-green-800/60',
    pillActive:
      'border-green-600 bg-green-600 text-white dark:border-green-300 dark:bg-green-600 dark:text-white',
    cardBorder: 'border-s-green-500 dark:border-s-green-300',
    chipActive: 'border-green-600 bg-green-600 text-white dark:border-green-300 dark:bg-green-600',
  },
];

const COSMETICS_PALETTE: CompanyColorTheme[] = [
  {
    id: 'cos-rose',
    dot: 'bg-rose-500 dark:bg-rose-400',
    bar: 'bg-rose-600 dark:bg-rose-400',
    pill: 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 dark:border-rose-600/80 dark:bg-rose-950/75 dark:text-rose-200 dark:hover:bg-rose-900/80',
    pillActive:
      'border-rose-600 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-600 dark:text-white',
    cardBorder: 'border-s-rose-500 dark:border-s-rose-400',
    chipActive: 'border-rose-600 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-600',
  },
  {
    id: 'cos-coral',
    dot: 'bg-[#e05246] dark:bg-[#f0766b]',
    bar: 'bg-[#dc4a3d] dark:bg-[#f0766b]',
    pill: 'border-[#f3b0aa] bg-[#fff1f0] text-[#9b2c23] hover:bg-[#ffe2df] dark:border-[#e05246]/70 dark:bg-[#3a1614] dark:text-[#ffbdb7] dark:hover:bg-[#4d1e1b]',
    pillActive:
      'border-[#c93e32] bg-[#c93e32] text-white dark:border-[#f06e63] dark:bg-[#c93e32] dark:text-white',
    cardBorder: 'border-s-[#e05246] dark:border-s-[#f0766b]',
    chipActive: 'border-[#c93e32] bg-[#c93e32] text-white dark:border-[#f06e63] dark:bg-[#c93e32]',
  },
  {
    id: 'cos-pink',
    dot: 'bg-pink-500 dark:bg-pink-400',
    bar: 'bg-pink-600 dark:bg-pink-400',
    pill: 'border-pink-300 bg-pink-50 text-pink-900 hover:bg-pink-100 dark:border-pink-600/80 dark:bg-pink-950/75 dark:text-pink-200 dark:hover:bg-pink-900/80',
    pillActive:
      'border-pink-700 bg-pink-700 text-white dark:border-pink-400 dark:bg-pink-600 dark:text-white',
    cardBorder: 'border-s-pink-500 dark:border-s-pink-400',
    chipActive: 'border-pink-700 bg-pink-700 text-white dark:border-pink-400 dark:bg-pink-600',
  },
  {
    id: 'cos-crimson',
    dot: 'bg-red-600 dark:bg-red-400',
    bar: 'bg-red-600 dark:bg-red-400',
    pill: 'border-red-300 bg-red-50 text-red-900 hover:bg-red-100 dark:border-red-600/80 dark:bg-red-950/75 dark:text-red-200 dark:hover:bg-red-900/80',
    pillActive:
      'border-red-700 bg-red-700 text-white dark:border-red-400 dark:bg-red-600 dark:text-white',
    cardBorder: 'border-s-red-600 dark:border-s-red-400',
    chipActive: 'border-red-700 bg-red-700 text-white dark:border-red-400 dark:bg-red-600',
  },
  {
    id: 'cos-burgundy',
    dot: 'bg-[#9f1239] dark:bg-[#fb7185]',
    bar: 'bg-[#9f1239] dark:bg-[#e11d48]',
    pill: 'border-[#e5a4b4] bg-[#fdf2f5] text-[#7f1d32] hover:bg-[#fae2e8] dark:border-[#be123c]/80 dark:bg-[#3b0c19] dark:text-[#fecdd3] dark:hover:bg-[#501022]',
    pillActive:
      'border-[#881337] bg-[#881337] text-white dark:border-[#fb7185] dark:bg-[#9f1239] dark:text-white',
    cardBorder: 'border-s-[#9f1239] dark:border-s-[#e11d48]',
    chipActive:
      'border-[#881337] bg-[#881337] text-white dark:border-[#fb7185] dark:bg-[#9f1239]',
  },
  {
    id: 'cos-brick',
    dot: 'bg-[#c2410c] dark:bg-[#fb923c]',
    bar: 'bg-[#c2410c] dark:bg-[#fb923c]',
    pill: 'border-[#fdba74] bg-[#fff7ed] text-[#9a3412] hover:bg-[#ffedd5] dark:border-[#ea580c]/70 dark:bg-[#3b1a0c] dark:text-[#fed7aa] dark:hover:bg-[#4f2411]',
    pillActive:
      'border-[#c2410c] bg-[#c2410c] text-white dark:border-[#fb923c] dark:bg-[#c2410c] dark:text-white',
    cardBorder: 'border-s-[#c2410c] dark:border-s-[#fb923c]',
    chipActive: 'border-[#c2410c] bg-[#c2410c] text-white dark:border-[#fb923c] dark:bg-[#c2410c]',
  },
];

const FALLBACK_THEME: CompanyColorTheme = {
  id: 'fallback',
  dot: 'bg-slate-400',
  bar: 'bg-slate-500',
  pill: 'border-slate-200 bg-slate-100/80 text-slate-700 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
  pillActive:
    'border-slate-800 bg-slate-800 text-white dark:border-teal-500 dark:bg-teal-600 dark:text-white',
  cardBorder: 'border-s-slate-300 dark:border-s-slate-600',
  chipActive: 'border-slate-800 bg-slate-800 text-white dark:border-teal-500 dark:bg-teal-600',
};

function stableIndex(id: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % length;
}

const CompanyColorContext = createContext<Map<string, CompanyColorTheme>>(new Map());

/**
 * Provides deterministic, collision-free color shades per company within each department:
 * distinct greens for Medicine, distinct reds for Cosmetics.
 */
export function CompanyColorProvider({
  companies,
  children,
}: {
  companies: Company[];
  children: ReactNode;
}) {
  const colorMap = useMemo(() => {
    const map = new Map<string, CompanyColorTheme>();
    const assignForDept = (dept: DepartmentId, palette: CompanyColorTheme[]) => {
      const sorted = companies
        .filter((c) => c.department === dept)
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      sorted.forEach((company, idx) => {
        map.set(company.id, palette[idx % palette.length]);
      });
    };
    assignForDept('medicine', MEDICINE_PALETTE);
    assignForDept('cosmetics', COSMETICS_PALETTE);
    return map;
  }, [companies]);

  return (
    <CompanyColorContext.Provider value={colorMap}>{children}</CompanyColorContext.Provider>
  );
}

/** Returns the assigned shade for a company (falling back deterministically to its department palette). */
export function useCompanyColor(
  companyId: string,
  department?: DepartmentId
): CompanyColorTheme {
  const colorMap = useContext(CompanyColorContext);
  const assigned = colorMap.get(companyId);
  if (assigned) return assigned;
  if (department === 'medicine') {
    return MEDICINE_PALETTE[stableIndex(companyId, MEDICINE_PALETTE.length)];
  }
  if (department === 'cosmetics') {
    return COSMETICS_PALETTE[stableIndex(companyId, COSMETICS_PALETTE.length)];
  }
  return FALLBACK_THEME;
}
