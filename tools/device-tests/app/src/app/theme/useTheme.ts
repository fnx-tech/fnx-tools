import type { ThemeMode } from '@fenix/ui';
import { useEffect, useSyncExternalStore } from 'react';
import { chooseThemeMode, currentThemeMode, subscribeThemeMode } from './themeStore';

const QUERY = '(prefers-color-scheme: dark)';

function prefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

function subscribeSystem(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export interface UseThemeReturn {
  mode: ThemeMode;
  /** Saves the choice in this browser; every page follows at once. */
  setMode: (next: ThemeMode) => void;
}

/** The chosen mode, and the only place that keeps Fenix's `.dark` class on the document in step with it and with the system. */
export function useTheme(): UseThemeReturn {
  const mode = useSyncExternalStore(subscribeThemeMode, currentThemeMode);
  const systemDark = useSyncExternalStore(subscribeSystem, prefersDark);
  const isDark = mode === 'dark' || (mode === 'system' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  return { mode, setMode: chooseThemeMode };
}
