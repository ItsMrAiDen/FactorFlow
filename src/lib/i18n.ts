import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BackupReason,
  CompanyRole,
  DepartmentId,
  DepartmentMeta,
  FactorBalanceState,
  FactorDirection,
  FactorStatus,
  PaymentMethod,
} from '../types';

export type AppLang = 'fa' | 'en';

const LANG_STORAGE_KEY = 'factorflow_lang_v1';

let currentLang: AppLang = readInitialLang();
const listeners = new Set<(lang: AppLang) => void>();

function readInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'fa') return saved;
  } catch {
    // ignore
  }
  return 'fa';
}

export function applyDocumentLanguage(lang: AppLang): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.title =
    lang === 'fa'
      ? 'FactorFlow — مدیریت فاکتور و تسویه داروخانه'
      : 'FactorFlow — Pharmacy Invoice & Settlement Manager';
}

// Sync initial document attributes on module load
applyDocumentLanguage(currentLang);

export function getLang(): AppLang {
  return currentLang;
}

export function setLang(next: AppLang): void {
  if (currentLang === next) return;
  currentLang = next;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  applyDocumentLanguage(next);
  for (const listener of listeners) {
    listener(next);
  }
}

export function toggleLang(): void {
  setLang(currentLang === 'fa' ? 'en' : 'fa');
}

export function tr(faText: string, enText: string, lang: AppLang = currentLang): string {
  return lang === 'fa' ? faText : enText;
}

export function useLang() {
  const [lang, setStateLang] = useState<AppLang>(currentLang);

  useEffect(() => {
    const handler = (next: AppLang) => setStateLang(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const translate = useCallback(
    (faText: string, enText: string) => (lang === 'fa' ? faText : enText),
    [lang]
  );

  return useMemo(
    () => ({
      lang,
      isFa: lang === 'fa',
      isEn: lang === 'en',
      setLang,
      toggleLang,
      tr: translate,
    }),
    [lang, translate]
  );
}

export function getDepartmentMeta(id: DepartmentId, lang: AppLang = currentLang): DepartmentMeta {
  if (lang === 'en') {
    return id === 'medicine'
      ? {
          id: 'medicine',
          name: 'Medicine & Pharmaceuticals',
          shortName: 'Medicine',
          description:
            'Prescription drugs, OTC medicine, medical supplies, and pharmaceutical distributors.',
        }
      : {
          id: 'cosmetics',
          name: 'Cosmetics, Beauty & Personal Care',
          shortName: 'Cosmetics',
          description: 'Skincare, makeup, toiletries, fragrances, and personal care suppliers.',
        };
  }
  return id === 'medicine'
    ? {
        id: 'medicine',
        name: 'دارو و محصولات دارویی',
        shortName: 'دارو',
        description: 'داروهای نسخه‌ای، داروهای بدون نسخه، تجهیزات پزشکی و شرکت‌های پخش دارو.',
      }
    : {
        id: 'cosmetics',
        name: 'آرایشی، بهداشتی و مراقبت شخصی',
        shortName: 'آرایشی و بهداشتی',
        description: 'محصولات مراقبت از پوست، آرایشی، بهداشتی، عطر و تأمین‌کنندگان مراقبت شخصی.',
      };
}

const ROLE_EN: Record<CompanyRole, string> = {
  Distributor: 'Distributor',
  Wholesaler: 'Wholesaler',
  'Sales Rep': 'Sales Rep',
  Vendor: 'Vendor',
  Other: 'Other',
};

const ROLE_FA: Record<CompanyRole, string> = {
  Distributor: 'پخش‌کننده',
  Wholesaler: 'عمده‌فروش',
  'Sales Rep': 'نماینده فروش',
  Vendor: 'فروشنده',
  Other: 'سایر',
};

export function getCompanyRoleLabel(role: CompanyRole, lang: AppLang = currentLang): string {
  return lang === 'fa' ? ROLE_FA[role] : ROLE_EN[role];
}

const METHOD_EN: Record<PaymentMethod, string> = {
  Cash: 'Cash',
  'Bank Transfer': 'Bank Transfer',
  Card: 'Card',
  Check: 'Check',
  Other: 'Other',
};

const METHOD_FA: Record<PaymentMethod, string> = {
  Cash: 'نقدی',
  'Bank Transfer': 'انتقال بانکی',
  Card: 'کارت',
  Check: 'چک',
  Other: 'سایر',
};

export function getPaymentMethodLabel(
  method: PaymentMethod,
  lang: AppLang = currentLang
): string {
  return lang === 'fa' ? METHOD_FA[method] : METHOD_EN[method];
}

const STATUS_EN: Record<FactorStatus | 'empty', string> = {
  unpaid: 'Unpaid',
  partial: 'Partial',
  settled: 'Settled',
  empty: 'No Factors',
};

const STATUS_FA: Record<FactorStatus | 'empty', string> = {
  unpaid: 'پرداخت‌نشده',
  partial: 'پرداخت جزئی',
  settled: 'تسویه‌شده',
  empty: 'بدون فاکتور',
};

export function getStatusLabel(
  status: FactorStatus | 'empty',
  lang: AppLang = currentLang
): string {
  return lang === 'fa' ? STATUS_FA[status] : STATUS_EN[status];
}

const BALANCE_EN: Record<FactorBalanceState, string> = {
  we_owe: 'We Owe',
  they_owe: 'They Owe',
  settled: 'Settled',
  overpaid_we_are_owed: 'Overpaid (Owed to Us)',
  overpaid_we_owe: 'Overpaid (We Owe)',
};

const BALANCE_FA: Record<FactorBalanceState, string> = {
  we_owe: 'ما بدهکاریم',
  they_owe: 'آن‌ها بدهکارند',
  settled: 'تسویه کامل',
  overpaid_we_are_owed: 'طلبکاریم',
  overpaid_we_owe: 'ما بدهکاریم',
};

export function getBalanceStateLabel(
  state: FactorBalanceState,
  lang: AppLang = currentLang
): string {
  return lang === 'fa' ? BALANCE_FA[state] : BALANCE_EN[state];
}

const DIR_OPT_EN: Record<FactorDirection, string> = {
  we_owe: 'We Owe (Payable)',
  they_owe: 'They Owe (Receivable)',
};

const DIR_OPT_FA: Record<FactorDirection, string> = {
  we_owe: 'ما بدهکاریم (پرداختنی)',
  they_owe: 'آن‌ها بدهکارند (دریافتنی)',
};

export function getDirectionOptionLabel(
  dir: FactorDirection,
  lang: AppLang = currentLang
): string {
  return lang === 'fa' ? DIR_OPT_FA[dir] : DIR_OPT_EN[dir];
}

const BACKUP_EN: Record<BackupReason, string> = {
  auto: 'Auto',
  manual: 'Manual',
  'pre-restore': 'Pre-restore',
  'pre-import': 'Pre-import',
};

const BACKUP_FA: Record<BackupReason, string> = {
  auto: 'خودکار',
  manual: 'دستی',
  'pre-restore': 'پیش از بازیابی',
  'pre-import': 'پیش از ورود پشتیبان',
};

export function getBackupReasonLabel(
  reason: BackupReason,
  lang: AppLang = currentLang
): string {
  return lang === 'fa' ? BACKUP_FA[reason] : BACKUP_EN[reason];
}
