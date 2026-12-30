import { useCallback, useEffect, useMemo, useState } from 'react';

export type AppTheme = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'factorflow_theme_v1';

let currentTheme: AppTheme = readInitialTheme();
const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'system';
}

export function hasExplicitThemePreference(): boolean {
  return getThemePreference() !== 'system';
}

function readInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage access issues
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  }
  return 'light';
}

export function applyDocumentTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', theme === 'dark' ? '#0f172a' : '#0f766e');
  }
}

// Sync initial document attributes on module load
applyDocumentTheme(currentTheme);

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemChange = (event: MediaQueryListEvent) => {
    if (hasExplicitThemePreference()) return;
    const next: AppTheme = event.matches ? 'dark' : 'light';
    if (currentTheme === next) return;
    currentTheme = next;
    applyDocumentTheme(next);
    for (const listener of listeners) {
      listener();
    }
  };
  if (typeof media.addEventListener === 'function') {
    media.addEventListener('change', onSystemChange);
  }
}

export function getTheme(): AppTheme {
  return currentTheme;
}

export function setTheme(next: AppTheme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  currentTheme = next;
  applyDocumentTheme(next);
  for (const listener of listeners) {
    listener();
  }
}

export function resetThemeToSystem(): void {
  try {
    localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // ignore
  }
  const systemTheme: AppTheme =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  if (currentTheme === systemTheme) {
    applyDocumentTheme(systemTheme);
    for (const listener of listeners) {
      listener();
    }
    return;
  }
  currentTheme = systemTheme;
  applyDocumentTheme(systemTheme);
  for (const listener of listeners) {
    listener();
  }
}

export function toggleTheme(): void {
  setTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

export function useTheme() {
  const [state, setState] = useState<{ theme: AppTheme; preference: ThemePreference }>(() => ({
    theme: currentTheme,
    preference: getThemePreference(),
  }));

  useEffect(() => {
    const handler = () =>
      setState({
        theme: currentTheme,
        preference: getThemePreference(),
      });
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const updateTheme = useCallback((next: AppTheme) => {
    setTheme(next);
  }, []);

  const toggle = useCallback(() => {
    toggleTheme();
  }, []);

  const resetToSystem = useCallback(() => {
    resetThemeToSystem();
  }, []);

  return useMemo(
    () => ({
      theme: state.theme,
      preference: state.preference,
      isDark: state.theme === 'dark',
      setTheme: updateTheme,
      toggleTheme: toggle,
      resetThemeToSystem: resetToSystem,
    }),
    [state.theme, state.preference, updateTheme, toggle, resetToSystem]
  );
}
