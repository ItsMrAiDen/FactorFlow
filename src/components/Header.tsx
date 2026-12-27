import {
  ArrowLeftRight,
  ChartColumn,
  Cloud,
  HardDrive,
  Lock,
  Pill,
  Receipt,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { DepartmentId, StorageMode } from '../types';

interface HeaderProps {
  activeDepartment: DepartmentId | null;
  statsActive: boolean;
  storageMode: StorageMode;
  accountLabel?: string | null;
  showLockButton: boolean;
  onGoHome: () => void;
  onOpenStats: () => void;
  onSwitchDepartment: (target: DepartmentId) => void;
  onOpenSettings: () => void;
  onLock: () => void;
}

export function Header({
  activeDepartment,
  statsActive,
  storageMode,
  accountLabel,
  showLockButton,
  onGoHome,
  onOpenStats,
  onSwitchDepartment,
  onOpenSettings,
  onLock,
}: HeaderProps) {
  const otherDepartment: DepartmentId | null =
    activeDepartment === 'medicine'
      ? 'cosmetics'
      : activeDepartment === 'cosmetics'
        ? 'medicine'
        : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Brand + Active Department Badge */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex shrink-0 items-center gap-2 rounded-xl py-1 pe-2 ps-1 text-start hover:bg-slate-100"
            title="بازگشت به صفحه انتخاب بخش"
            aria-label="FactorFlow — صفحه انتخاب بخش"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Receipt className="h-4 w-4" />
            </span>
            <span className="hidden text-base font-extrabold tracking-tight text-slate-900 sm:inline">
              FactorFlow
            </span>
          </button>

          {activeDepartment && (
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
              <span>{activeDepartment === 'medicine' ? 'دارو' : 'آرایشی'}</span>
            </span>
          )}
        </div>

        {/* Navigation & Actions */}
        <nav aria-label="ابزارهای اصلی" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {otherDepartment && (
            <button
              type="button"
              onClick={() => onSwitchDepartment(otherDepartment)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm ${
                otherDepartment === 'medicine'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
              }`}
              title={`رفتن به بخش ${otherDepartment === 'medicine' ? 'دارو و محصولات دارویی' : 'آرایشی، بهداشتی و مراقبت شخصی'}`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                تغییر به {otherDepartment === 'medicine' ? 'دارو' : 'آرایشی'}
              </span>
              <span className="sm:hidden">
                {otherDepartment === 'medicine' ? 'دارو' : 'آرایشی'}
              </span>
            </button>
          )}

          <span
            className="hidden max-w-[160px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 md:inline-flex"
            title={
              storageMode === 'firebase'
                ? `حساب ابری فعال: ${accountLabel || 'همگام‌سازی‌شده'}`
                : 'ذخیره‌شده به‌صورت محلی در IndexedDB مرورگر'
            }
          >
            {storageMode === 'firebase' ? (
              <>
                <Cloud className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                <span className="truncate">{accountLabel || 'ابری'}</span>
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>محلی</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={onOpenStats}
            aria-current={statsActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm ${
              statsActive
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            aria-label="آمار و تحلیل"
            title="آمار و تحلیل خرید، بدهی‌ها و روند ماهانه"
          >
            <ChartColumn className={`h-4 w-4 ${statsActive ? 'text-white' : 'text-slate-600'}`} />
            <span className="hidden sm:inline">آمار</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3 sm:text-sm"
            aria-label="تنظیمات"
            title="تنظیمات و پشتیبان‌گیری"
          >
            <Settings className="h-4 w-4 text-slate-600" />
            <span className="hidden sm:inline">تنظیمات</span>
          </button>

          {showLockButton && (
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 sm:px-3 sm:text-sm"
              aria-label="قفل کردن برنامه"
              title="قفل کردن برنامه"
            >
              <Lock className="h-4 w-4" />
              <span className="hidden sm:inline">قفل</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
