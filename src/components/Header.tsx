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
} from 'lucide-react';
import type { DepartmentId, StorageMode } from '../types';
import { getDepartmentMeta, useLang } from '../lib/i18n';
import { formatNumber } from '../lib/format';
import { LangToggleButton } from './LangToggleButton';

interface HeaderProps {
  activeDepartment: DepartmentId | null;
  statsActive: boolean;
  storageMode: StorageMode;
  accountLabel?: string | null;
  pendingSyncCount?: number;
  syncing?: boolean;
  showLockButton: boolean;
  onGoHome: () => void;
  onOpenStats: () => void;
  onSwitchDepartment: (target: DepartmentId) => void;
  onSyncNow?: () => void;
  onOpenSettings: () => void;
  onLock: () => void;
}

export function Header({
  activeDepartment,
  statsActive,
  storageMode,
  accountLabel,
  pendingSyncCount = 0,
  syncing = false,
  showLockButton,
  onGoHome,
  onOpenStats,
  onSwitchDepartment,
  onSyncNow,
  onOpenSettings,
  onLock,
}: HeaderProps) {
  const { lang, tr } = useLang();
  const otherDepartment: DepartmentId | null =
    activeDepartment === 'medicine'
      ? 'cosmetics'
      : activeDepartment === 'cosmetics'
        ? 'medicine'
        : null;
  const activeMeta = activeDepartment ? getDepartmentMeta(activeDepartment, lang) : null;
  const otherMeta = otherDepartment ? getDepartmentMeta(otherDepartment, lang) : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Brand + Active Department Badge */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex shrink-0 items-center gap-2 rounded-xl py-1 pe-2 ps-1 text-start hover:bg-slate-100"
            title={tr('بازگشت به صفحه انتخاب بخش', 'Return to department selection')}
            aria-label={tr('FactorFlow — صفحه انتخاب بخش', 'FactorFlow — Department selector')}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Receipt className="h-4 w-4" />
            </span>
            <span className="hidden text-base font-extrabold tracking-tight text-slate-900 sm:inline">
              FactorFlow
            </span>
          </button>

          {activeDepartment && activeMeta && (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                activeDepartment === 'medicine'
                  ? 'border-teal-200 bg-teal-50 text-teal-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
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
          className="flex shrink-0 items-center gap-1.5 sm:gap-2"
        >
          {otherDepartment && otherMeta && (
            <button
              type="button"
              onClick={() => onSwitchDepartment(otherDepartment)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm ${
                otherDepartment === 'medicine'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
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
              className={`hidden max-w-[175px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium md:inline-flex ${
                pendingSyncCount > 0
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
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
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-700" />
              ) : pendingSyncCount > 0 ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-teal-700" />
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
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 md:inline-flex"
              title={tr('ذخیره‌شده به‌صورت محلی در IndexedDB مرورگر', 'Stored locally in browser IndexedDB')}
            >
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>{tr('محلی', 'Local')}</span>
            </span>
          )}

          <LangToggleButton />

          <button
            type="button"
            onClick={onOpenStats}
            aria-current={statsActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm ${
              statsActive
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            aria-label={tr('آمار و تحلیل', 'Analytics')}
            title={tr(
              'آمار و تحلیل خرید، بدهی‌ها و روند ماهانه',
              'Purchase analytics, balances, and monthly trends'
            )}
          >
            <ChartColumn className={`h-4 w-4 ${statsActive ? 'text-white' : 'text-slate-600'}`} />
            <span className="hidden sm:inline">{tr('آمار', 'Analytics')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3 sm:text-sm"
            aria-label={tr('تنظیمات', 'Settings')}
            title={tr('تنظیمات و پشتیبان‌گیری', 'Settings and backups')}
          >
            <Settings className="h-4 w-4 text-slate-600" />
            <span className="hidden sm:inline">{tr('تنظیمات', 'Settings')}</span>
          </button>

          {showLockButton && (
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 sm:px-3 sm:text-sm"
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
