import { tr } from './i18n';

const PIN_HASH_KEY = 'factorflow_pin_hash_v1';
const PIN_SALT_KEY = 'factorflow_pin_salt_v1';
const SESSION_UNLOCK_KEY = 'factorflow_session_unlocked_v1';
const LOCAL_ONLY_OVERRIDE_KEY = 'factorflow_local_only_v1';

export function getEnvPin(): string | null {
  const raw = (import.meta.env.VITE_APP_PIN ?? '').trim();
  if (/^\d{4,6}$/.test(raw)) return raw;
  return null;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function hasStoredPin(): boolean {
  if (getEnvPin()) return true;
  try {
    return Boolean(localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

export function isUsingEnvPin(): boolean {
  return getEnvPin() !== null;
}

export function isSessionUnlocked(): boolean {
  try {
    return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSessionUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    } else {
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function getLocalOnlyOverride(): boolean {
  try {
    return localStorage.getItem(LOCAL_ONLY_OVERRIDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalOnlyOverride(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(LOCAL_ONLY_OVERRIDE_KEY, '1');
    } else {
      localStorage.removeItem(LOCAL_ONLY_OVERRIDE_KEY);
    }
  } catch {
    // Ignore localStorage restrictions
  }
}

function getOrCreateSalt(): string {
  try {
    let salt = localStorage.getItem(PIN_SALT_KEY);
    if (!salt) {
      salt = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
      localStorage.setItem(PIN_SALT_KEY, salt);
    }
    return salt;
  } catch {
    return 'ff_default_salt';
  }
}

async function hashString(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Lightweight deterministic fallback if Web Crypto is unavailable (e.g., plain HTTP LAN)
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function savePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) {
    throw new Error(tr('رمز باید ۴ تا ۶ رقمی باشد.', 'PIN must be 4 to 6 digits.'));
  }
  const salt = getOrCreateSalt();
  const digest = await hashString(`${salt}:${pin}`);
  localStorage.setItem(PIN_HASH_KEY, digest);
}

export function clearStoredPin(): void {
  try {
    localStorage.removeItem(PIN_HASH_KEY);
  } catch {
    // ignore
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  const envPin = getEnvPin();
  if (envPin !== null) {
    return pin === envPin;
  }
  const stored = localStorage.getItem(PIN_HASH_KEY);
  if (!stored) return false;
  const salt = getOrCreateSalt();
  const digest = await hashString(`${salt}:${pin}`);
  return digest === stored;
}
