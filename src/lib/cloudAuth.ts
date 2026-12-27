import { getLang, tr } from './i18n';

export interface CloudUser {
  uid: string;
  email: string;
  displayName: string;
}

export interface ServerCapabilities {
  cloudEnabled: boolean;
  emailResetEnabled: boolean;
  reachable: boolean;
}

const CLOUD_CAPABLE_CACHE_KEY = 'factorflow_cloud_capable_v1';
const CLOUD_USER_CACHE_KEY = 'factorflow_cloud_user_v1';

export function getCachedCloudCapable(): boolean {
  try {
    return localStorage.getItem(CLOUD_CAPABLE_CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCachedCloudCapable(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(CLOUD_CAPABLE_CACHE_KEY, '1');
    else localStorage.removeItem(CLOUD_CAPABLE_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function getCachedCloudUser(): CloudUser | null {
  try {
    const raw = localStorage.getItem(CLOUD_USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudUser>;
    if (typeof parsed.uid === 'string' && typeof parsed.email === 'string') {
      return {
        uid: parsed.uid,
        email: parsed.email,
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setCachedCloudUser(user: CloudUser | null): void {
  try {
    if (user) {
      localStorage.setItem(CLOUD_USER_CACHE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CLOUD_USER_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

export async function checkServerCapabilities(): Promise<ServerCapabilities> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!res.ok) {
      setCachedCloudCapable(false);
      return { cloudEnabled: false, emailResetEnabled: false, reachable: true };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      setCachedCloudCapable(false);
      return { cloudEnabled: false, emailResetEnabled: false, reachable: true };
    }
    const data = (await res.json()) as { cloudEnabled?: boolean; emailResetEnabled?: boolean };
    const cloudEnabled = Boolean(data.cloudEnabled);
    setCachedCloudCapable(cloudEnabled);
    return {
      cloudEnabled,
      emailResetEnabled: Boolean(data.emailResetEnabled),
      reachable: true,
    };
  } catch {
    // Offline or timed out: preserve previous cloud capability so offline PWA still opens user's cached cloud account.
    return {
      cloudEnabled: getCachedCloudCapable(),
      emailResetEnabled: false,
      reachable: false,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchSessionUser(): Promise<{ user: CloudUser | null; offline: boolean }> {
  try {
    const res = await fetch('/api/auth', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'X-App-Lang': getLang() },
    });
    if (res.status === 401) {
      setCachedCloudUser(null);
      return { user: null, offline: false };
    }
    if (!res.ok) {
      return { user: getCachedCloudUser(), offline: true };
    }
    const data = (await res.json()) as { user?: CloudUser };
    const user = data.user ?? null;
    setCachedCloudUser(user);
    return { user, offline: false };
  } catch {
    return { user: getCachedCloudUser(), offline: true };
  }
}

async function postAuth<T>(payload: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/auth', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Lang': getLang(),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      tr(
        'اتصال اینترنت برقرار نیست. برای انجام این کار به اینترنت نیاز است.',
        'No internet connection. An active connection is required for this action.'
      )
    );
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || tr('درخواست با خطا مواجه شد.', 'Request failed.'));
  }
  return data;
}

export async function signInWithEmail(email: string, password: string): Promise<CloudUser> {
  const data = await postAuth<{ user: CloudUser }>({
    action: 'login',
    email: email.trim(),
    password,
  });
  setCachedCloudUser(data.user);
  return data.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<CloudUser> {
  const data = await postAuth<{ user: CloudUser }>({
    action: 'register',
    email: email.trim(),
    password,
    displayName: (displayName ?? '').trim(),
  });
  setCachedCloudUser(data.user);
  return data.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await postAuth<{ ok: boolean }>({
    action: 'forgot_password',
    email: email.trim(),
  });
}

export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  await postAuth<{ ok: boolean }>({
    action: 'reset_password',
    token,
    newPassword,
  });
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await postAuth<{ ok: boolean }>({
    action: 'change_password',
    currentPassword,
    newPassword,
  });
}

export async function signOutAccount(): Promise<void> {
  setCachedCloudUser(null);
  try {
    await fetch('/api/auth', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Lang': getLang(),
      },
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch {
    // Allow signing out cleanly even if offline
  }
}

export function describeAuthError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return tr('خطا در احراز هویت. لطفاً دوباره تلاش کنید.', 'Authentication error. Please try again.');
}
