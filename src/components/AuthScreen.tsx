import { useState, type FormEvent } from 'react';
import {
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  Loader2,
  LogIn,
  Mail,
  Receipt,
  UserPlus,
} from 'lucide-react';
import {
  confirmPasswordReset,
  describeAuthError,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  type CloudUser,
} from '../lib/cloudAuth';
import { useLang } from '../lib/i18n';
import { LangToggleButton } from './LangToggleButton';
import { ThemeToggleButton } from './ThemeToggleButton';

interface AuthScreenProps {
  emailResetEnabled: boolean;
  initialResetToken?: string | null;
  onAuthenticated: (user: CloudUser) => void;
  onUseLocalMode: () => void;
  onClearResetToken?: () => void;
}

type AuthMode = 'login' | 'register' | 'reset' | 'confirm_reset';

export function AuthScreen({
  emailResetEnabled,
  initialResetToken,
  onAuthenticated,
  onUseLocalMode,
  onClearResetToken,
}: AuthScreenProps) {
  const { tr } = useLang();
  const [mode, setMode] = useState<AuthMode>(initialResetToken ? 'confirm_reset' : 'login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setInfo('');
    if (next !== 'confirm_reset') {
      onClearResetToken?.();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setInfo('');

    if (mode === 'confirm_reset') {
      if (password.length < 6) {
        setError(
          tr('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', 'New password must be at least 6 characters.')
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(tr('رمز عبور و تکرار آن یکسان نیستند.', 'Passwords do not match.'));
        return;
      }
      setBusy(true);
      try {
        await confirmPasswordReset(initialResetToken ?? '', password);
        setPassword('');
        setConfirmPassword('');
        onClearResetToken?.();
        setMode('login');
        setInfo(
          tr(
            'رمز عبور با موفقیت تغییر یافت. اکنون با رمز جدید وارد شوید.',
            'Password updated successfully. You can now sign in with your new password.'
          )
        );
      } catch (err) {
        setError(describeAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError(tr('لطفاً ایمیل خود را وارد کنید.', 'Please enter your email address.'));
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(cleanEmail);
        setInfo(
          tr(
            'اگر حسابی با این ایمیل ثبت شده باشد، لینک بازیابی ارسال شد.',
            'If an account exists for this email, a reset link has been sent.'
          )
        );
      } catch (err) {
        setError(describeAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(
        tr('رمز عبور باید حداقل ۶ کاراکتر باشد.', 'Password must be at least 6 characters.')
      );
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError(tr('رمز عبور و تکرار آن یکسان نیستند.', 'Passwords do not match.'));
      return;
    }

    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await signInWithEmail(cleanEmail, password)
          : await registerWithEmail(cleanEmail, password, displayName);
      onAuthenticated(user);
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-100/70 px-4 py-8 dark:bg-slate-950">
      <div className="mb-3 flex w-full max-w-md items-center justify-end gap-2">
        <ThemeToggleButton />
        <LangToggleButton />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-xs dark:bg-teal-600">
            <Receipt className="h-6 w-6" />
          </div>
          <div className="mt-3 text-xs font-bold tracking-wider text-teal-700 dark:text-teal-400">FactorFlow</div>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-100">
            {mode === 'login'
              ? tr('ورود به حساب کاربری', 'Sign in to FactorFlow')
              : mode === 'register'
                ? tr('ساخت حساب جدید', 'Create a New Account')
                : mode === 'confirm_reset'
                  ? tr('تنظیم رمز عبور جدید', 'Set a New Password')
                  : tr('بازیابی رمز عبور', 'Reset Password')}
          </h1>
          <p className="mt-1.5 text-xs leading-6 text-slate-600 dark:text-slate-300">
            {mode === 'reset'
              ? tr(
                  'ایمیل خود را وارد کنید تا لینک تغییر رمز عبور برایتان ارسال شود.',
                  'Enter your email address to receive a password reset link.'
                )
              : mode === 'confirm_reset'
                ? tr('رمز عبور جدید حساب خود را وارد کنید.', 'Choose a new password for your account.')
                : tr(
                    'با حساب شخصی خود، فاکتورها و پرداخت‌ها به‌صورت خصوصی بین گوشی و لپ‌تاپ همگام می‌شوند و به‌صورت آفلاین نیز در دسترس‌اند.',
                    'Sync your factors and payments privately across phone and laptop, with full offline access.'
                  )}
          </p>
        </div>

        {/* Mode Tabs */}
        {(mode === 'login' || mode === 'register') && (
          <div
            role="tablist"
            aria-label={tr('حالت ورود یا ثبت‌نام', 'Sign in or create account')}
            className="mt-5 flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              disabled={busy}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold sm:text-sm ${
                mode === 'login'
                  ? 'border-slate-200 bg-white text-slate-900 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <LogIn className="h-4 w-4" />
              <span>{tr('ورود', 'Sign In')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              disabled={busy}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold sm:text-sm ${
                mode === 'register'
                  ? 'border-slate-200 bg-white text-slate-900 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>{tr('ساخت حساب', 'Create Account')}</span>
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('نام فروشگاه یا نام شما (اختیاری)', 'Store Name or Your Name (optional)')}
              </label>
              <input
                id="auth-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={tr('مثلاً: داروخانه مرکزی', 'e.g. Central Pharmacy')}
                disabled={busy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
              />
            </div>
          )}

          {mode !== 'confirm_reset' && (
            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('ایمیل', 'Email')} <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                disabled={busy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-start text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
              />
            </div>
          )}

          {mode === 'reset' && !emailResetEnabled && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
              {tr(
                'ارسال ایمیل بازیابی در این سرور تنظیم نشده است (`RESEND_API_KEY`). در صورت ورود به حساب می‌توانید رمز خود را از «تنظیمات ← حساب و امنیت» تغییر دهید.',
                'Password reset email (`RESEND_API_KEY`) is not configured on this server. Once signed in, you can change your password under Settings → Account & Security.'
              )}
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="auth-password" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {mode === 'confirm_reset' ? tr('رمز عبور جدید', 'New Password') : tr('رمز عبور', 'Password')}{' '}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 hover:underline dark:text-teal-400 dark:hover:text-teal-300"
                  >
                    {tr('فراموشی رمز عبور؟', 'Forgot password?')}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tr('حداقل ۶ کاراکتر', 'At least 6 characters')}
                  disabled={busy}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pe-10 ps-3 text-start text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? tr('پنهان کردن رمز', 'Hide password') : tr('نمایش رمز', 'Show password')}
                  className="absolute top-1/2 end-2.5 -translate-y-1/2 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {(mode === 'register' || mode === 'confirm_reset') && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {tr('تکرار رمز عبور', 'Confirm Password')} <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={tr('تکرار رمز عبور', 'Confirm password')}
                disabled={busy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-start text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 font-medium text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {info && (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 font-medium text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || (mode === 'reset' && !emailResetEnabled)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === 'reset' ? (
              <Mail className="h-4 w-4" />
            ) : (
              <Cloud className="h-4 w-4" />
            )}
            <span>
              {busy
                ? tr('لطفاً صبر کنید...', 'Please wait...')
                : mode === 'login'
                  ? tr('ورود به FactorFlow', 'Sign in to FactorFlow')
                  : mode === 'register'
                    ? tr('ساخت حساب و شروع', 'Create Account & Start')
                    : mode === 'confirm_reset'
                      ? tr('ذخیره رمز عبور جدید', 'Save New Password')
                      : tr('ارسال لینک بازیابی', 'Send Reset Link')}
            </span>
          </button>

          {(mode === 'reset' || mode === 'confirm_reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              disabled={busy}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {tr('بازگشت به صفحه ورود', 'Back to Sign In')}
            </button>
          )}
        </form>

        {/* Local-Only Fallback Option */}
        <div className="mt-5 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
          <button
            type="button"
            onClick={onUseLocalMode}
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <HardDrive className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>
              {tr(
                'استفاده محلی فقط روی همین دستگاه (بدون ساخت حساب)',
                'Use locally on this device only (no account)'
              )}
            </span>
          </button>
          <p className="mt-1.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            {tr(
              'اطلاعات هر حساب کاملاً اختصاصی است و هیچ کاربری به داده‌های حساب دیگر دسترسی ندارد.',
              'Each account is strictly private and isolated from all other users.'
            )}
          </p>
        </div>
      </div>
    </main>
  );
}
