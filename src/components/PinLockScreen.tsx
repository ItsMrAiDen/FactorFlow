import { useCallback, useEffect, useState } from 'react';
import { CornerDownLeft, Delete, Lock, LogOut, Receipt, ShieldCheck } from 'lucide-react';
import { hasStoredPin, isUsingEnvPin, isValidPin, savePin, verifyPin } from '../lib/auth';
import { formatNumber } from '../lib/format';
import { useLang } from '../lib/i18n';
import { LangToggleButton } from './LangToggleButton';
import { ThemeToggleButton } from './ThemeToggleButton';

interface PinLockScreenProps {
  onUnlock: () => void;
  accountLabel?: string;
  onSignOut?: () => void;
}

type Step = 'unlock' | 'setup_create' | 'setup_confirm';

const MAX_LEN = 6;
const MIN_LEN = 4;

export function PinLockScreen({ onUnlock, accountLabel, onSignOut }: PinLockScreenProps) {
  const { tr } = useLang();
  const needsSetup = !hasStoredPin();
  const [step, setStep] = useState<Step>(needsSetup ? 'setup_create' : 'unlock');
  const [pin, setPin] = useState('');
  const [draftPin, setDraftPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const envPinActive = isUsingEnvPin();

  const submitPin = useCallback(
    async (value: string) => {
      if (busy) return;
      if (value.length < MIN_LEN || value.length > MAX_LEN) {
        setError(
          tr(
            `رمز را ${formatNumber(MIN_LEN)} تا ${formatNumber(MAX_LEN)} رقمی وارد کنید.`,
            `Enter a ${MIN_LEN} to ${MAX_LEN} digit PIN.`
          )
        );
        return;
      }

      setBusy(true);
      setError('');
      try {
        if (step === 'unlock') {
          const ok = await verifyPin(value);
          if (ok) {
            onUnlock();
          } else {
            setError(tr('رمز نادرست است. لطفاً دوباره تلاش کنید.', 'Incorrect PIN. Please try again.'));
            setPin('');
          }
        } else if (step === 'setup_create') {
          if (!isValidPin(value)) {
            setError(tr('رمز باید ۴ تا ۶ رقمی باشد.', 'PIN must be 4 to 6 digits.'));
          } else {
            setDraftPin(value);
            setPin('');
            setStep('setup_confirm');
          }
        } else if (step === 'setup_confirm') {
          if (value !== draftPin) {
            setError(
              tr('رمزها یکسان نیستند. لطفاً دوباره تلاش کنید.', 'PINs do not match. Please try again.')
            );
            setDraftPin('');
            setPin('');
            setStep('setup_create');
          } else {
            await savePin(value);
            onUnlock();
          }
        }
      } catch {
        setError(tr('بررسی رمز ممکن نشد. لطفاً دوباره تلاش کنید.', 'Could not verify PIN. Please try again.'));
      } finally {
        setBusy(false);
      }
    },
    [busy, draftPin, onUnlock, step, tr]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (busy) return;
      setError('');
      setPin((prev) => (prev.length < MAX_LEN ? prev + digit : prev));
    },
    [busy]
  );

  const backspace = useCallback(() => {
    if (busy) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, [busy]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, backspace, pin, submitPin]);

  const title =
    step === 'unlock'
      ? tr('ورود رمز کارکنان', 'Staff PIN Entry')
      : step === 'setup_create'
        ? tr('تنظیم رمز فروشگاه', 'Set Store PIN')
        : tr('تأیید رمز فروشگاه', 'Confirm Store PIN');

  const subtitle =
    step === 'unlock'
      ? envPinActive
        ? tr(
            'محافظت‌شده با رمز تعریف‌شده در تنظیمات محیط اجرا.',
            'Protected by the environment-configured PIN.'
          )
        : tr(
            'رمز ۴ تا ۶ رقمی خود را برای ورود به FactorFlow وارد کنید.',
            'Enter your 4 to 6 digit PIN to unlock FactorFlow.'
          )
      : step === 'setup_create'
        ? tr(
            'راه‌اندازی اولیه (مرحله ۱ از ۲): یک رمز ۴ تا ۶ رقمی برای محافظت از فاکتورها انتخاب کنید.',
            'First-time setup (Step 1 of 2): Choose a 4 to 6 digit PIN to protect your store.'
          )
        : tr(
            'راه‌اندازی اولیه (مرحله ۲ از ۲): همان رمز را دوباره وارد کنید تا ذخیره شود.',
            'First-time setup (Step 2 of 2): Re-enter the same PIN to save it.'
          );

  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-100/70 px-4 py-8 dark:bg-slate-950">
      <div className="mb-3 flex w-full max-w-sm items-center justify-end gap-2">
        <ThemeToggleButton />
        <LangToggleButton />
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        {/* Brand + Icon */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
            <Receipt className="h-3.5 w-3.5" />
            <span>FactorFlow</span>
          </div>

          <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm dark:bg-teal-600">
            {step === 'unlock' ? <Lock className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
          </div>

          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">{title}</h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">{subtitle}</p>
        </div>

        {/* PIN Dots */}
        <div
          className="mt-6 flex items-center justify-center gap-3"
          role="img"
          aria-label={tr(
            `${formatNumber(pin.length)} رقم از ${formatNumber(MAX_LEN)} رقم وارد شده است`,
            `${pin.length} of ${MAX_LEN} digits entered`
          )}
        >
          {Array.from({ length: MAX_LEN }).map((_, i) => {
            const filled = i < pin.length;
            const optionalSlot = i >= MIN_LEN;
            return (
              <span
                key={i}
                className={`h-4 w-4 rounded-full border-2 transition-colors ${
                  filled
                    ? 'border-teal-700 bg-teal-700 dark:border-teal-400 dark:bg-teal-400'
                    : optionalSlot
                      ? 'border-dashed border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-950'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                }`}
              />
            );
          })}
        </div>

        <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
          {tr('۴ تا ۶ رقم · لمس صفحه یا استفاده از صفحه‌کلید', '4–6 digits · Tap keypad or type')}
        </p>

        {/* Error Message */}
        <div
          className="mt-2 min-h-[22px] text-center text-xs font-semibold text-red-700 dark:text-red-400"
          role={error ? 'alert' : undefined}
          aria-live="polite"
        >
          {error}
        </div>

        {/* Numeric Keypad */}
        <div className="mt-2 grid grid-cols-3 gap-2.5" dir="ltr">
          {keypadDigits.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              disabled={busy || pin.length >= MAX_LEN}
              aria-label={tr(`رقم ${formatNumber(Number(digit))}`, `Digit ${digit}`)}
              className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:active:bg-slate-600"
            >
              {formatNumber(Number(digit))}
            </button>
          ))}
          <button
            type="button"
            onClick={backspace}
            disabled={busy || pin.length === 0}
            aria-label={tr('پاک کردن آخرین رقم', 'Backspace')}
            className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:active:bg-slate-600"
          >
            <Delete className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            disabled={busy || pin.length >= MAX_LEN}
            aria-label={tr('رقم ۰', 'Digit 0')}
            className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:active:bg-slate-600"
          >
            {formatNumber(0)}
          </button>
          <button
            type="button"
            onClick={() => void submitPin(pin)}
            disabled={busy || pin.length < MIN_LEN}
            aria-label={step === 'unlock' ? tr('ورود', 'Unlock') : tr('ادامه', 'Continue')}
            className="flex h-13 items-center justify-center rounded-xl bg-teal-700 text-white transition-colors hover:bg-teal-800 active:bg-teal-900 disabled:bg-slate-200 disabled:text-slate-500 dark:bg-teal-600 dark:hover:bg-teal-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            <CornerDownLeft className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void submitPin(pin)}
          disabled={busy || pin.length < MIN_LEN}
          className="mt-4 w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 dark:bg-teal-600 dark:hover:bg-teal-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
        >
          {busy
            ? tr('در حال بررسی...', 'Checking...')
            : step === 'unlock'
              ? tr('باز کردن FactorFlow', 'Unlock FactorFlow')
              : step === 'setup_create'
                ? tr('مرحله بعد: تأیید رمز', 'Next: Confirm PIN')
                : tr('ذخیره رمز و ورود', 'Save PIN & Enter')}
        </button>

        {step === 'setup_confirm' && (
          <button
            type="button"
            onClick={() => {
              setStep('setup_create');
              setDraftPin('');
              setPin('');
              setError('');
            }}
            className="mt-2 w-full rounded-lg py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {tr('بازگشت و تغییر رمز', 'Back and change PIN')}
          </button>
        )}

        {accountLabel && onSignOut && (
          <div className="mt-4 border-t border-slate-100 pt-3 text-center dark:border-slate-800">
            <p className="truncate text-xs text-slate-500 dark:text-slate-400" dir="ltr">
              {accountLabel}
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{tr('خروج از حساب کاربری', 'Sign Out')}</span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
