import {
  ArrowLeftRight,
  ChartColumn,
  Cloud,
  CloudOff,
  HardDrive,
  Lock,
  Pill,
  Receipt,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { DepartmentId, StorageMode } from '../types';
import { useCurrency } from '../lib/currency';
import { getDepartmentMeta, useLang } from '../lib/i18n';
import { formatNumber } from '../lib/format';
import { LangToggleButton } from './LangToggleButton';
import { ThemeToggleButton } from './ThemeToggleButton';

interface HeaderProps {
  activeDepartment: DepartmentId | null;
  allFactorsActive: boolean;
  statsActive: boolean;
  settlementsActive: boolean;
  deletedCount?: number;
  storageMode: StorageMode;
  accountLabel?: string | null;
  pendingSyncCount?: number;
  syncing?: boolean;
  showLockButton: boolean;
  onGoHome: () => void;
  onOpenAllFactors: () => void;
  onOpenStats: () => void;
  onOpenSettlements: () => void;
  onOpenTrash?: () => void;
  onSwitchDepartment: (target: DepartmentId) => void;
  onSyncNow?: () => void;
  onOpenSettings: () => void;
  onLock: () => void;
}

export function Header({
  activeDepartment,
  allFactorsActive,
  statsActive,
  settlementsActive,
  deletedCount = 0,
  storageMode,
  accountLabel,
  pendingSyncCount = 0,
  syncing = false,
  showLockButton,
  onGoHome,
  onOpenAllFactors,
  onOpenStats,
  onOpenSettlements,
  onOpenTrash,
  onSwitchDepartment,
  onSyncNow,
  onOpenSettings,
  onLock,
}: HeaderProps) {
  const { lang, tr } = useLang();
  const { isRial, toggleUnit } = useCurrency();
  const otherDepartment: DepartmentId | null =
    activeDepartment === 'medicine'
      ? 'cosmetics'
      : activeDepartment === 'cosmetics'
        ? 'medicine'
        : null;
  const activeMeta = activeDepartment ? getDepartmentMeta(activeDepartment, lang) : null;
  const otherMeta = otherDepartment ? getDepartmentMeta(otherDepartment, lang) : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5 px-2.5 py-1.5 sm:px-5 sm:py-0">
        {/* Brand + Active Department Badge */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex shrink-0 items-center gap-2 rounded-xl py-1 pe-2 ps-1 text-start transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            title={tr('بازگشت به صفحه انتخاب بخش', 'Return to department selection')}
            aria-label={tr('FactorFlow — صفحه انتخاب بخش', 'FactorFlow — Department selector')}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white dark:bg-teal-600">
              <Receipt className="h-4 w-4" />
            </span>
            <span className="hidden text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:inline">
              FactorFlow
            </span>
          </button>

          {activeDepartment && activeMeta && (
            <span
              className={`hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${
                activeDepartment === 'medicine'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {activeDepartment === 'medicine' ? (
                <Pill className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{activeMeta.shortName}</span>
            </span>
          )}
        </div>

        {/* Navigation & Actions */}
        <nav
          aria-label={tr('ابزارهای اصلی', 'Main toolbar')}
          className="flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2"
        >
          {otherDepartment && otherMeta && (
            <button
              type="button"
              onClick={() => onSwitchDepartment(otherDepartment)}
              className={`inline-flex min-h-9 items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-3 sm:text-sm ${
                otherDepartment === 'medicine'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60'
                  : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60'
              }`}
              title={`${tr('رفتن به بخش', 'Switch to')} ${otherMeta.name}`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {tr('تغییر به', 'Switch to')} {otherMeta.shortName}
              </span>
              <span className="sm:hidden">{otherMeta.shortName}</span>
            </button>
          )}

          {storageMode === 'cloud' ? (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncing}
              className={`hidden min-h-9 max-w-[175px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors md:inline-flex ${
                pendingSyncCount > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-900/60'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
              title={
                pendingSyncCount > 0
                  ? tr(
                      `${formatNumber(pendingSyncCount)} تغییر در انتظار همگام‌سازی — برای همگام‌سازی کلیک کنید`,
                      `${formatNumber(pendingSyncCount)} pending changes — click to sync now`
                    )
                  : tr(
                      `حساب ابری همگام‌سازی‌شده: ${accountLabel || ''} — برای به‌روزرسانی کلیک کنید`,
                      `Synced cloud account: ${accountLabel || ''} — click to refresh`
                    )
              }
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-700 dark:text-teal-400" />
              ) : pendingSyncCount > 0 ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
              )}
              <span className="truncate">
                {syncing
                  ? tr('در حال همگام‌سازی...', 'Syncing...')
                  : pendingSyncCount > 0
                    ? tr('در صف همگام‌سازی', 'Sync queued')
                    : accountLabel || tr('ابری', 'Cloud')}
              </span>
            </button>
          ) : (
            <span
              className="hidden min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 md:inline-flex"
              title={tr('ذخیره‌شده به‌صورت محلی در IndexedDB مرورگر', 'Stored locally in browser IndexedDB')}
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
              <span>{tr('محلی', 'Local')}</span>
            </span>
          )}

          <button
            type="button"
            id="header-currency-toggle"
            onClick={toggleUnit}
            aria-label={
              isRial
                ? tr('نمایش و ورود به ریال — کلیک برای تغییر به تومان', 'Displaying in Rial — click to switch to Toman')
                : tr('نمایش و ورود به تومان — کلیک برای تغییر به ریال', 'Displaying in Toman — click to switch to Rial')
            }
            title={
              isRial
                ? tr('واحد فعال: ریال (کلیک برای تومان)', 'Active unit: Rial (click for Toman)')
                : tr('واحد فعال: تومان (کلیک برای ریال)', 'Active unit: Toman (click for Rial)')
            }
            className={`inline-flex min-h-9 items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-bold transition-colors sm:px-2.5 ${
              isRial
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5 opacity-70" />
            <span>{isRial ? tr('ریال', 'Rial') : tr('تومان', 'Toman')}</span>
          </button>

          <ThemeToggleButton compactOnMobile />
          <LangToggleButton />

          <button
            type="button"
            id="header-all-factors-btn"
            onClick={onOpenAllFactors}
            aria-current={allFactorsActive ? 'page' : undefined}
            aria-pressed={allFactorsActive}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:text-sm ${
              allFactorsActive
                ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600 dark:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
            aria-label={tr('همه فاکتورها', 'All Factors')}
            title={tr(
              'مشاهده همه فاکتورهای دارو و آرایشی‌بهداشتی',
              'View every factor across Medicine and Cosmetics'
            )}
          >
            <Receipt
              className={`h-4 w-4 ${allFactorsActive ? 'text-white' : 'text-teal-700 dark:text-teal-400'}`}
            />
            <span className="hidden lg:inline">{tr('فاکتورها', 'Factors')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettlements}
            aria-current={settlementsActive ? 'page' : undefined}
            aria-pressed={settlementsActive}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:text-sm ${
              settlementsActive
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
            aria-label={tr('تسویه‌ها', 'Settlements')}
            title={tr(
              'مشاهده و ثبت همه تسویه‌ها و پرداخت‌ها',
              'View all settlements and record new payments'
            )}
          >
            <Wallet
              className={`h-4 w-4 ${settlementsActive ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'}`}
            />
            <span className="hidden lg:inline">{tr('تسویه‌ها', 'Settlements')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenStats}
            aria-current={statsActive ? 'page' : undefined}
            aria-pressed={statsActive}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:text-sm ${
              statsActive
                ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-500 dark:bg-teal-600 dark:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
            aria-label={tr('آمار و تحلیل', 'Analytics')}
            title={tr(
              'آمار و تحلیل خرید، بدهی‌ها و روند ماهانه',
              'Purchase analytics, balances, and monthly trends'
            )}
          >
            <ChartColumn className={`h-4 w-4 ${statsActive ? 'text-white' : 'text-slate-600 dark:text-slate-300'}`} />
            <span className="hidden lg:inline">{tr('آمار', 'Analytics')}</span>
          </button>

          {deletedCount > 0 && onOpenTrash && (
            <button
              type="button"
              id="header-trash-btn"
              onClick={onOpenTrash}
              aria-label={tr('حذف‌شده‌های اخیر', 'Recently Deleted')}
              title={tr(
                `${formatNumber(deletedCount)} مورد در حذف‌شده‌های اخیر`,
                `${deletedCount} item${deletedCount > 1 ? 's' : ''} in Recently Deleted`
              )}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="tabular-nums">{formatNumber(deletedCount)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:px-3 sm:text-sm"
            aria-label={tr('تنظیمات', 'Settings')}
            title={tr('تنظیمات و پشتیبان‌گیری', 'Settings and backups')}
          >
            <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span className="hidden sm:inline">{tr('تنظیمات', 'Settings')}</span>
          </button>

          {showLockButton && (
            <button
              type="button"
              onClick={onLock}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300 sm:px-3 sm:text-sm"
              aria-label={tr('قفل کردن برنامه', 'Lock app')}
              title={tr('قفل کردن برنامه', 'Lock app')}
            >
              <Lock className="h-4 w-4" />
              <span className="hidden sm:inline">{tr('قفل', 'Lock')}</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
