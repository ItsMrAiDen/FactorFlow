import { getFirebaseAuthCtx, hasFirebaseEnv } from './firebaseClient';

export interface CloudUser {
  uid: string;
  email: string;
  displayName: string;
}

function toCloudUser(user: import('firebase/auth').User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? '',
  };
}

export function describeAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message : '';

  if (code === 'auth/invalid-email') return 'فرمت ایمیل معتبر نیست.';
  if (code === 'auth/email-already-in-use') return 'این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید.';
  if (code === 'auth/weak-password') return 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-credential'
  ) {
    return 'ایمیل یا رمز عبور نادرست است.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تعداد تلاش‌های ناموفق زیاد بود. چند دقیقه بعد دوباره امتحان کنید.';
  }
  if (code === 'auth/network-request-failed') {
    return 'اتصال اینترنت برقرار نیست. برای ورود یا ساخت حساب به اینترنت نیاز است.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'برای امنیت بیشتر، یک بار از حساب خارج شوید و دوباره وارد شوید.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'ورود با ایمیل و رمز عبور در تنظیمات Firebase فعال نشده است.';
  }
  return msg || 'خطا در احراز هویت. لطفاً دوباره تلاش کنید.';
}

export async function subscribeAuthUser(
  onChange: (user: CloudUser | null) => void,
  onError?: (err: Error) => void
): Promise<() => void> {
  if (!hasFirebaseEnv()) {
    onChange(null);
    return () => {};
  }
  try {
    const { auth, fa } = await getFirebaseAuthCtx();
    return fa.onAuthStateChanged(
      auth,
      (fbUser) => onChange(toCloudUser(fbUser)),
      (err) => onError?.(err)
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error('Failed to initialize auth'));
    return () => {};
  }
}

export async function signInWithEmail(email: string, password: string): Promise<CloudUser> {
  const { auth, fa } = await getFirebaseAuthCtx();
  const cred = await fa.signInWithEmailAndPassword(auth, email.trim(), password);
  return {
    uid: cred.user.uid,
    email: cred.user.email ?? email.trim(),
    displayName: cred.user.displayName ?? '',
  };
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<CloudUser> {
  const { auth, fa } = await getFirebaseAuthCtx();
  const cred = await fa.createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = (displayName ?? '').trim();
  if (cleanName) {
    try {
      await fa.updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // Non-fatal if profile display name update fails
    }
  }
  return {
    uid: cred.user.uid,
    email: cred.user.email ?? email.trim(),
    displayName: cleanName || cred.user.displayName || '',
  };
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { auth, fa } = await getFirebaseAuthCtx();
  await fa.sendPasswordResetEmail(auth, email.trim());
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const { auth, fa } = await getFirebaseAuthCtx();
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('کاربر وارد حساب نشده است.');
  }
  const credential = fa.EmailAuthProvider.credential(user.email, currentPassword);
  await fa.reauthenticateWithCredential(user, credential);
  await fa.updatePassword(user, newPassword);
}

export async function signOutAccount(): Promise<void> {
  if (!hasFirebaseEnv()) return;
  const { auth, fa } = await getFirebaseAuthCtx();
  await fa.signOut(auth);
}

export async function getCurrentCloudUid(): Promise<string | null> {
  if (!hasFirebaseEnv()) return null;
  const { auth } = await getFirebaseAuthCtx();
  return auth.currentUser?.uid ?? null;
}
