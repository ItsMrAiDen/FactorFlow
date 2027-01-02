import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChartColumn,
  Database,
  Download,
  Loader2,
  Pill,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  type BackupSummary,
  type DepartmentId,
  type DepartmentSummary,
} from '../types';
import { formatBytes, formatNumber, formatPercent, roundCurrency } from '../lib/format';
import { getDepartmentMeta, useLang } from '../lib/i18n';
import { Money } from './Money';

interface DepartmentSelectorProps {
  medicineSummary: DepartmentSummary;
  cosmeticsSummary: DepartmentSummary;
  hasAnyData: boolean;
  hasSampleData: boolean;
  onSelect: (department: DepartmentId) => void;
  onOpenAllFactors: () => void;
  onOpenStats: () => void;
  onOpenSettlements: () => void;
  onLoadSampleData: () => void;
  onClearSampleData: () => Promise<void>;
  onRequestResetStore: () => void;
  onCreateBackup: () => Promise<BackupSummary>;
  onDownloadBackup: () => Promise<void>;
}

export function DepartmentSelector({
  medicineSummary,
  cosmeticsSummary,
  hasAnyData,
  hasSampleData,
  onSelect,
  onOpenAllFactors,
  onOpenStats,
  onOpenSettlements,
  onLoadSampleData,
  onClearSampleData,
  onRequestResetStore,
  onCreateBackup,
  onDownloadBackup,
}: DepartmentSelectorProps) {
  const { lang, isFa, tr } = useLang();
  const [backupBusy, setBackupBusy] = useState<'create' | 'download' | 'clear-sample' | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const ForwardArrow = isFa ? ArrowLeft : ArrowRight;

  const handleManualBackup = async () => {
    setBackupBusy('create');
    setBackupMsg(null);
    try {
      const result = await onCreateBackup();
      setBackupMsg({
        kind: 'ok',
        text: tr(
          `پشتیبان دستی ثبت شد: ${formatNumber(result.factorCount)} فاکتور، ${formatNumber(result.paymentCount)} پرداخت و ${formatNumber(result.receiptCount)} رسید (${formatBytes(result.sizeBytes)}). این نسخه داخل همین مرورگر نگهداری می‌شود و از تنظیمات نیز قابل بازیابی است.`,
          `Manual backup saved: ${formatNumber(result.factorCount)} factors, ${formatNumber(result.paymentCount)} payments, and ${formatNumber(result.receiptCount)} receipts (${formatBytes(result.sizeBytes)}). Stored in this browser and restorable from Settings.`
        ),
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('ثبت پشتیبان ناموفق بود.', 'Backup failed.'),
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupBusy('download');
    setBackupMsg(null);
    try {
      await onDownloadBackup();
      setBackupMsg({
        kind: 'ok',
        text: tr(
          'فایل پشتیبان (JSON) شامل عکس رسیدها دانلود شد. برای انتقال به لپ‌تاپ یا گوشی دیگر، همین فایل را در بخش «تنظیمات ← پشتیبان‌ها» وارد کنید.',
          'Backup JSON (including receipt photos) downloaded. Import this file under Settings → Backups to transfer to another device.'
        ),
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('دانلود فایل پشتیبان ناموفق بود.', 'Download failed.'),
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const combinedCompanies = medicineSummary.companyCount + cosmeticsSummary.companyCount;
  const combinedFactors = medicineSummary.factorCount + cosmeticsSummary.factorCount;
  const combinedBilled = roundCurrency(medicineSummary.totalBilled + cosmeticsSummary.totalBilled);
  const combinedPaid = roundCurrency(medicineSummary.totalPaid + cosmeticsSummary.totalPaid);
  const combinedRemaining = roundCurrency(
    medicineSummary.totalRemaining + cosmeticsSummary.totalRemaining
  );
  const combinedPaidPct =
    combinedBilled > 0 ? Math.min(100, Math.round((combinedPaid / combinedBilled) * 100)) : 0;

  const cards: Array<{
    id: DepartmentId;
    summary: DepartmentSummary;
    accentBorder: string;
    accentSurface: string;
    accentIconBg: string;
    accentBadge: string;
    accentBar: string;
    accentBtn: string;
    icon: typeof Pill;
  }> = [
    {
      id: 'medicine',
      summary: medicineSummary,
      accentBorder: 'border-teal-200 hover:border-teal-500 dark:border-teal-900/70 dark:hover:border-teal-500',
      accentSurface: 'bg-teal-50/50 border-teal-100 dark:bg-teal-950/35 dark:border-teal-900/60',
      accentIconBg: 'bg-teal-700 text-white dark:bg-teal-600',
      accentBadge: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800',
      accentBar: 'bg-teal-600 dark:bg-teal-500',
      accentBtn: 'bg-teal-700 group-hover:bg-teal-800 text-white dark:bg-teal-600 dark:group-hover:bg-teal-500',
      icon: Pill,
    },
    {
      id: 'cosmetics',
      summary: cosmeticsSummary,
      accentBorder: 'border-rose-200 hover:border-rose-500 dark:border-rose-900/70 dark:hover:border-rose-500',
      accentSurface: 'bg-rose-50/50 border-rose-100 dark:bg-rose-950/35 dark:border-rose-900/60',
      accentIconBg: 'bg-rose-600 text-white dark:bg-rose-600',
      accentBadge: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
      accentBar: 'bg-rose-600 dark:bg-rose-500',
      accentBtn: 'bg-rose-600 group-hover:bg-rose-700 text-white dark:bg-rose-600 dark:group-hover:bg-rose-500',
      icon: Sparkles,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Page Heading */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            {tr('انتخاب بخش داروخانه', 'Select Department')}
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {tr(
              'هر بخش تأمین‌کنندگان، فاکتورها و تسویه‌حساب‌های مستقل خود را دارد.',
              'Each department tracks its own suppliers, invoices, and payment settlements.'
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            id="home-all-factors-btn"
            onClick={onOpenAllFactors}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-900 shadow-xs transition-colors hover:border-teal-300 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
          >
            <Receipt className="h-4 w-4" />
            <span>{tr('همه فاکتورها', 'All Factors')}</span>
            <ForwardArrow className="h-4 w-4 opacity-70" />
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
          >
            <ChartColumn className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>{tr('داشبورد آمار و تحلیل', 'Analytics Dashboard')}</span>
            <ForwardArrow className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          </button>
        </div>
      </div>

      {/* Two Department Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {cards.map((card) => {
          const meta = getDepartmentMeta(card.id, lang);
          const Icon = card.icon;
          const paidPct =
            card.summary.totalBilled > 0
              ? Math.min(100, Math.round((card.summary.totalPaid / card.summary.totalBilled) * 100))
              : 0;

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelect(card.id)}
              aria-labelledby={`dept-card-title-${card.id}`}
              className={`group flex flex-col justify-between rounded-2xl border-2 bg-white p-5 text-start shadow-xs transition-colors dark:bg-slate-900 sm:p-6 ${card.accentBorder}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${card.accentIconBg}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${card.accentBadge}`}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      {formatNumber(card.summary.companyCount)}{' '}
                      {tr('شرکت', card.summary.companyCount === 1 ? 'company' : 'companies')}
                    </span>
                  </div>
                </div>

                <h2
                  id={`dept-card-title-${card.id}`}
                  className="mt-4 text-xl font-extrabold text-slate-900 dark:text-slate-100"
                >
                  {meta.name}
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">{meta.description}</p>

                {/* Metrics Panel */}
                <div className={`mt-5 space-y-2.5 rounded-xl border p-3.5 ${card.accentSurface}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {tr('مجموع فاکتورها', 'Total Billed')}
                    </span>
                    <div className="text-end text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      <Money amount={card.summary.totalBilled} />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {tr('پرداخت‌شده', 'Total Paid')}
                    </span>
                    <div className="text-end text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      <Money
                        amount={card.summary.totalPaid}
                        rialClassName="text-emerald-700/75 dark:text-emerald-400/75"
                      />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {tr('باقیمانده', 'Remaining')}
                    </span>
                    <div
                      className={`text-end text-sm font-bold tabular-nums ${
                        card.summary.totalRemaining > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      <Money
                        amount={card.summary.totalRemaining}
                        rialClassName={
                          card.summary.totalRemaining > 0
                            ? 'text-red-600/80 dark:text-red-400/80'
                            : 'text-emerald-700/75 dark:text-emerald-400/75'
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Pure CSS Progress Bar */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      {formatNumber(card.summary.factorCount)}{' '}
                      {tr(
                        'فاکتور ثبت‌شده',
                        card.summary.factorCount === 1 ? 'factor recorded' : 'factors recorded'
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatPercent(paidPct)} {tr('تسویه‌شده', 'settled')}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${card.accentBar}`}
                      style={{ width: `${paidPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div
                className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${card.accentBtn}`}
              >
                <span>
                  {tr(`ورود به بخش ${meta.shortName}`, `Open ${meta.shortName}`)}
                </span>
                <ForwardArrow className="h-4 w-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Combined Store Totals + Backup Strip */}
      <section
        aria-label={tr('مجموع کل فروشگاه و پشتیبان‌گیری', 'Combined store totals and backup')}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {tr('مجموع کل فروشگاه', 'Combined Store Totals')}
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {formatNumber(combinedCompanies)}{' '}
                {tr('شرکت', combinedCompanies === 1 ? 'company' : 'companies')} ·{' '}
                {formatNumber(combinedFactors)}{' '}
                {tr('فاکتور', combinedFactors === 1 ? 'factor' : 'factors')}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:w-44">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${combinedPaidPct}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                {formatPercent(combinedPaidPct)} {tr('کل فروشگاه پرداخت شده', 'of store total paid')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-6">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('مجموع فاکتورها', 'Total Billed')}
              </div>
              <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                <Money amount={combinedBilled} />
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('مجموع پرداختی', 'Total Paid')}
              </div>
              <div className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                <Money amount={combinedPaid} rialClassName="text-emerald-700/75 dark:text-emerald-400/75" />
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('باقیمانده کل', 'Total Remaining')}
              </div>
              <div
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  combinedRemaining > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <Money
                  amount={combinedRemaining}
                  rialClassName={
                    combinedRemaining > 0 ? 'text-red-600/80 dark:text-red-400/80' : 'text-emerald-700/75 dark:text-emerald-400/75'
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Calm Backup Controls */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>
              <strong className="text-slate-800 dark:text-slate-100">{tr('پشتیبان‌گیری سریع:', 'Quick Backup:')}</strong>{' '}
              {tr(
                'یک نسخه کامل درون مرورگر ذخیره کنید یا فایل JSON را برای انتقال به دستگاه دیگر دانلود کنید.',
                'Save a snapshot inside this browser or download a JSON file to move data to another device.'
              )}
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              id="home-settlements-btn"
              onClick={onOpenSettlements}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{tr('دفتر تسویه‌ها', 'Settlements')}</span>
            </button>
            <button
              type="button"
              id="home-backup-create-btn"
              disabled={backupBusy !== null}
              onClick={() => void handleManualBackup()}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            >
              {backupBusy === 'create' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>
                {backupBusy === 'create'
                  ? tr('در حال ثبت...', 'Saving...')
                  : tr('ثبت پشتیبان دستی', 'Create Snapshot')}
              </span>
            </button>
            <button
              type="button"
              id="home-backup-download-btn"
              disabled={backupBusy !== null}
              onClick={() => void handleDownloadBackup()}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {backupBusy === 'download' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                {backupBusy === 'download'
                  ? tr('در حال آماده‌سازی...', 'Preparing...')
                  : tr('دانلود فایل پشتیبان (JSON)', 'Download Backup (JSON)')}
              </span>
            </button>
            {hasAnyData && !hasSampleData && (
              <button
                type="button"
                id="home-reset-store-btn"
                disabled={backupBusy !== null}
                onClick={onRequestResetStore}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-900/80 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{tr('بازنشانی به حالت خالی', 'Reset to Clean Default')}</span>
              </button>
            )}
          </div>
        </div>

        {backupMsg && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-5 font-medium ${
              backupMsg.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            {backupMsg.text}
          </div>
        )}

        {/* Empty Store Starter Prompt */}
        {!hasAnyData && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              <Database className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>
                {tr(
                  'فروشگاه در حال حاضر خالی است. می‌توانید با کلیک روی یک بخش تأمین‌کننده بسازید یا ابتدا داده‌های نمونه را امتحان کنید.',
                  'Your store is currently empty. Select a department above to add a supplier, or load sample drugstore data to explore.'
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="shrink-0 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {tr('بارگذاری داده‌های نمونه داروخانه', 'Load Sample Drugstore Data')}
            </button>
          </div>
        )}

        {/* Active Sample / Test Data Cleanup Strip */}
        {hasSampleData && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 dark:border-amber-900/70 dark:bg-amber-950/35 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs leading-5 text-amber-900 dark:text-amber-200">
              <Database className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                {tr(
                  'داده‌های آزمایشی نمونه در برنامه فعال هستند. هر زمان بخواهید می‌توانید داده‌های نمونه را پاک کنید یا کل برنامه را به حالت خالی برگردانید.',
                  'Sample test data is currently loaded. Remove sample entries anytime or reset the entire store to a clean default state.'
                )}
              </span>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                id="home-clear-sample-btn"
                disabled={backupBusy !== null}
                onClick={async () => {
                  setBackupBusy('clear-sample');
                  try {
                    await onClearSampleData();
                  } finally {
                    setBackupBusy(null);
                  }
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/60"
              >
                {backupBusy === 'clear-sample' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>{tr('پاک کردن داده‌های نمونه', 'Remove Sample Data')}</span>
              </button>
              <button
                type="button"
                id="home-reset-store-btn"
                disabled={backupBusy !== null}
                onClick={onRequestResetStore}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{tr('بازنشانی کامل (حذف همه)', 'Reset All to Default')}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
