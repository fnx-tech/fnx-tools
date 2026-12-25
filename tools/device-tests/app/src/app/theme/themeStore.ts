import type { ThemeMode } from '@fenix/ui';

import { THEME_STORAGE_KEY } from '../firstPaintRules';

export { THEME_STORAGE_KEY };

const MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

function isThemeMode(value: unknown): value is ThemeMode {
  return MODES.includes(value as ThemeMode);
}

// Storage can be blocked (private mode, site data off): the choice then lasts until the page closes.
function readSaved(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSaved(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // The choice still holds for this page.
  }
}

function initialMode(): ThemeMode {
  const saved = readSaved();
  return isThemeMode(saved) ? saved : 'system';
}

let current: ThemeMode = initialMode();
const listeners = new Set<() => void>();

/** The mode the page is in now: the saved choice, else following the system. */
export function currentThemeMode(): ThemeMode {
  return current;
}

export function chooseThemeMode(next: ThemeMode): void {
  if (!isThemeMode(next) || next === current) return;
  current = next;
  writeSaved(next);
  for (const listener of listeners) listener();
}

export function subscribeThemeMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the saved choice again; tests call it after changing storage. */
export function resetThemeMode(): void {
  current = initialMode();
  for (const listener of listeners) listener();
}
