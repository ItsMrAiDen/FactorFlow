import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChartColumn,
  Database,
  Download,
  Loader2,
  Pill,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  DEPARTMENTS,
  type BackupSummary,
  type DepartmentId,
  type DepartmentSummary,
} from '../types';
import { formatBytes, formatNumber, formatPercent, roundCurrency } from '../lib/format';
import { Money } from './Money';

interface DepartmentSelectorProps {
  medicineSummary: DepartmentSummary;
  cosmeticsSummary: DepartmentSummary;
  hasAnyData: boolean;
  onSelect: (department: DepartmentId) => void;
  onOpenStats: () => void;
  onLoadSampleData: () => void;
  onCreateBackup: () => Promise<BackupSummary>;
  onDownloadBackup: () => Promise<void>;
}

export function DepartmentSelector({
  medicineSummary,
  cosmeticsSummary,
  hasAnyData,
  onSelect,
  onOpenStats,
  onLoadSampleData,
  onCreateBackup,
  onDownloadBackup,
}: DepartmentSelectorProps) {
  const [backupBusy, setBackupBusy] = useState<'create' | 'download' | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleManualBackup = async () => {
    setBackupBusy('create');
    setBackupMsg(null);
    try {
      const result = await onCreateBackup();
      setBackupMsg({
        kind: 'ok',
        text: `پشتیبان دستی ثبت شد: ${formatNumber(result.factorCount)} فاکتور، ${formatNumber(result.paymentCount)} پرداخت و ${formatNumber(result.receiptCount)} رسید (${formatBytes(result.sizeBytes)}). این نسخه داخل همین مرورگر نگهداری می‌شود و از تنظیمات نیز قابل بازیابی است.`,
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ثبت پشتیبان ناموفق بود.',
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
        text: 'فایل پشتیبان (JSON) شامل عکس رسیدها دانلود شد. برای انتقال به لپ‌تاپ یا گوشی دیگر، همین فایل را در بخش «تنظیمات ← پشتیبان‌ها» وارد کنید.',
      });
    } catch (err) {
      setBackupMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'دانلود فایل پشتیبان ناموفق بود.',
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
      accentBorder: 'border-teal-200 hover:border-teal-500',
      accentSurface: 'bg-teal-50/50 border-teal-100',
      accentIconBg: 'bg-teal-700 text-white',
      accentBadge: 'bg-teal-50 text-teal-800 border-teal-200',
      accentBar: 'bg-teal-600',
      accentBtn: 'bg-teal-700 group-hover:bg-teal-800 text-white',
      icon: Pill,
    },
    {
      id: 'cosmetics',
      summary: cosmeticsSummary,
      accentBorder: 'border-rose-200 hover:border-rose-500',
      accentSurface: 'bg-rose-50/50 border-rose-100',
      accentIconBg: 'bg-rose-600 text-white',
      accentBadge: 'bg-rose-50 text-rose-800 border-rose-200',
      accentBar: 'bg-rose-600',
      accentBtn: 'bg-rose-600 group-hover:bg-rose-700 text-white',
      icon: Sparkles,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Page Heading */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            انتخاب بخش داروخانه
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            هر بخش تأمین‌کنندگان، فاکتورها و تسویه‌حساب‌های مستقل خود را دارد.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStats}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs hover:border-slate-400 hover:bg-slate-50"
        >
          <ChartColumn className="h-4 w-4 text-indigo-600" />
          <span>داشبورد آمار و تحلیل</span>
          <ArrowLeft className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {/* Two Department Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {cards.map((card) => {
          const meta = DEPARTMENTS[card.id];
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
              className={`group flex flex-col justify-between rounded-2xl border-2 bg-white p-5 text-start shadow-xs sm:p-6 ${card.accentBorder}`}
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
                      {formatNumber(card.summary.companyCount)} شرکت
                    </span>
                  </div>
                </div>

                <h2
                  id={`dept-card-title-${card.id}`}
                  className="mt-4 text-xl font-extrabold text-slate-900"
                >
                  {meta.name}
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">{meta.description}</p>

                {/* Metrics Panel */}
                <div className={`mt-5 space-y-2.5 rounded-xl border p-3.5 ${card.accentSurface}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600">مجموع فاکتورها</span>
                    <div className="text-end text-sm font-bold text-slate-900 tabular-nums">
                      <Money amount={card.summary.totalBilled} />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200/70 pt-2">
                    <span className="text-xs font-medium text-slate-600">پرداخت‌شده</span>
                    <div className="text-end text-sm font-bold text-emerald-700 tabular-nums">
                      <Money
                        amount={card.summary.totalPaid}
                        rialClassName="text-emerald-700/75"
                      />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200/70 pt-2">
                    <span className="text-xs font-medium text-slate-600">باقیمانده</span>
                    <div
                      className={`text-end text-sm font-bold tabular-nums ${
                        card.summary.totalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      <Money
                        amount={card.summary.totalRemaining}
                        rialClassName={
                          card.summary.totalRemaining > 0
                            ? 'text-red-600/80'
                            : 'text-emerald-700/75'
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Pure CSS Progress Bar */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
                    <span>{formatNumber(card.summary.factorCount)} فاکتور ثبت‌شده</span>
                    <span className="font-semibold tabular-nums">
                      {formatPercent(paidPct)} تسویه‌شده
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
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
                <span>ورود به بخش {meta.shortName}</span>
                <ArrowLeft className="h-4 w-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Combined Store Totals + Backup Strip */}
      <section
        aria-label="مجموع کل فروشگاه و پشتیبان‌گیری"
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">مجموع کل فروشگاه</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {formatNumber(combinedCompanies)} شرکت · {formatNumber(combinedFactors)} فاکتور
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-100 sm:w-44">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${combinedPaidPct}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {formatPercent(combinedPaidPct)} کل فروشگاه پرداخت شده
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-6">
            <div>
              <div className="text-xs font-medium text-slate-500">مجموع فاکتورها</div>
              <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                <Money amount={combinedBilled} />
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">مجموع پرداختی</div>
              <div className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                <Money amount={combinedPaid} rialClassName="text-emerald-700/75" />
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">باقیمانده کل</div>
              <div
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  combinedRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                <Money
                  amount={combinedRemaining}
                  rialClassName={
                    combinedRemaining > 0 ? 'text-red-600/80' : 'text-emerald-700/75'
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Calm Backup Controls */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs leading-5 text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              <strong className="text-slate-800">پشتیبان‌گیری سریع:</strong> یک نسخه کامل درون
              مرورگر ذخیره کنید یا فایل JSON را برای انتقال به دستگاه دیگر دانلود کنید.
            </span>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <button
              type="button"
              id="home-backup-create-btn"
              disabled={backupBusy !== null}
              onClick={() => void handleManualBackup()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
            >
              {backupBusy === 'create' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>{backupBusy === 'create' ? 'در حال ثبت...' : 'ثبت پشتیبان دستی'}</span>
            </button>
            <button
              type="button"
              id="home-backup-download-btn"
              disabled={backupBusy !== null}
              onClick={() => void handleDownloadBackup()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {backupBusy === 'download' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                {backupBusy === 'download' ? 'در حال آماده‌سازی...' : 'دانلود فایل پشتیبان (JSON)'}
              </span>
            </button>
          </div>
        </div>

        {backupMsg && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-5 font-medium ${
              backupMsg.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {backupMsg.text}
          </div>
        )}

        {/* Empty Store Starter Prompt */}
        {!hasAnyData && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs leading-5 text-slate-600">
              <Database className="h-4 w-4 shrink-0 text-teal-700" />
              <span>
                فروشگاه در حال حاضر خالی است. می‌توانید با کلیک روی یک بخش تأمین‌کننده بسازید یا
                ابتدا داده‌های نمونه را امتحان کنید.
              </span>
            </div>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="shrink-0 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              بارگذاری داده‌های نمونه داروخانه
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
