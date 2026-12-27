import { useCallback, useEffect, useState } from 'react';
import { CornerDownLeft, Delete, Lock, LogOut, Receipt, ShieldCheck } from 'lucide-react';
import { hasStoredPin, isUsingEnvPin, isValidPin, savePin, verifyPin } from '../lib/auth';
import { formatNumber } from '../lib/format';

interface PinLockScreenProps {
  onUnlock: () => void;
  accountLabel?: string;
  onSignOut?: () => void;
}

type Step = 'unlock' | 'setup_create' | 'setup_confirm';

const MAX_LEN = 6;
const MIN_LEN = 4;

export function PinLockScreen({ onUnlock, accountLabel, onSignOut }: PinLockScreenProps) {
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
        setError(`رمز را ${formatNumber(MIN_LEN)} تا ${formatNumber(MAX_LEN)} رقمی وارد کنید.`);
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
            setError('رمز نادرست است. لطفاً دوباره تلاش کنید.');
            setPin('');
          }
        } else if (step === 'setup_create') {
          if (!isValidPin(value)) {
            setError('رمز باید ۴ تا ۶ رقمی باشد.');
          } else {
            setDraftPin(value);
            setPin('');
            setStep('setup_confirm');
          }
        } else if (step === 'setup_confirm') {
          if (value !== draftPin) {
            setError('رمزها یکسان نیستند. لطفاً دوباره تلاش کنید.');
            setDraftPin('');
            setPin('');
            setStep('setup_create');
          } else {
            await savePin(value);
            onUnlock();
          }
        }
      } catch {
        setError('بررسی رمز ممکن نشد. لطفاً دوباره تلاش کنید.');
      } finally {
        setBusy(false);
      }
    },
    [busy, draftPin, onUnlock, step]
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
      ? 'ورود رمز کارکنان'
      : step === 'setup_create'
        ? 'تنظیم رمز فروشگاه'
        : 'تأیید رمز فروشگاه';

  const subtitle =
    step === 'unlock'
      ? envPinActive
        ? 'محافظت‌شده با رمز تعریف‌شده در تنظیمات محیط اجرا.'
        : 'رمز ۴ تا ۶ رقمی خود را برای ورود به FactorFlow وارد کنید.'
      : step === 'setup_create'
        ? 'راه‌اندازی اولیه (مرحله ۱ از ۲): یک رمز ۴ تا ۶ رقمی برای محافظت از فاکتورها انتخاب کنید.'
        : 'راه‌اندازی اولیه (مرحله ۲ از ۲): همان رمز را دوباره وارد کنید تا ذخیره شود.';

  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100/70 px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        {/* Brand + Icon */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
            <Receipt className="h-3.5 w-3.5" />
            <span>FactorFlow</span>
          </div>

          <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            {step === 'unlock' ? <Lock className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
          </div>

          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">{subtitle}</p>
        </div>

        {/* PIN Dots */}
        <div
          className="mt-6 flex items-center justify-center gap-3"
          role="img"
          aria-label={`${formatNumber(pin.length)} رقم از ${formatNumber(MAX_LEN)} رقم وارد شده است`}
        >
          {Array.from({ length: MAX_LEN }).map((_, i) => {
            const filled = i < pin.length;
            const optionalSlot = i >= MIN_LEN;
            return (
              <span
                key={i}
                className={`h-4 w-4 rounded-full border-2 transition-colors ${
                  filled
                    ? 'border-teal-700 bg-teal-700'
                    : optionalSlot
                      ? 'border-dashed border-slate-300 bg-slate-50'
                      : 'border-slate-300 bg-white'
                }`}
              />
            );
          })}
        </div>

        <p className="mt-2.5 text-center text-xs text-slate-500">
          ۴ تا ۶ رقم · لمس صفحه یا استفاده از صفحه‌کلید
        </p>

        {/* Error Message */}
        <div
          className="mt-2 min-h-[22px] text-center text-xs font-semibold text-red-700"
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
              aria-label={`رقم ${formatNumber(Number(digit))}`}
              className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-800 hover:border-slate-300 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
            >
              {formatNumber(Number(digit))}
            </button>
          ))}
          <button
            type="button"
            onClick={backspace}
            disabled={busy || pin.length === 0}
            aria-label="پاک کردن آخرین رقم"
            className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-40"
          >
            <Delete className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            disabled={busy || pin.length >= MAX_LEN}
            aria-label="رقم ۰"
            className="flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-800 hover:border-slate-300 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
          >
            {formatNumber(0)}
          </button>
          <button
            type="button"
            onClick={() => void submitPin(pin)}
            disabled={busy || pin.length < MIN_LEN}
            aria-label={step === 'unlock' ? 'ورود' : 'ادامه'}
            className="flex h-13 items-center justify-center rounded-xl bg-teal-700 text-white hover:bg-teal-800 active:bg-teal-900 disabled:bg-slate-200 disabled:text-slate-500"
          >
            <CornerDownLeft className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void submitPin(pin)}
          disabled={busy || pin.length < MIN_LEN}
          className="mt-4 w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {busy
            ? 'در حال بررسی...'
            : step === 'unlock'
              ? 'باز کردن FactorFlow'
              : step === 'setup_create'
                ? 'مرحله بعد: تأیید رمز'
                : 'ذخیره رمز و ورود'}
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
            className="mt-2 w-full rounded-lg py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            بازگشت و تغییر رمز
          </button>
        )}

        {accountLabel && onSignOut && (
          <div className="mt-4 border-t border-slate-100 pt-3 text-center">
            <p className="truncate text-xs text-slate-500" dir="ltr">
              {accountLabel}
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج از حساب کاربری</span>
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
