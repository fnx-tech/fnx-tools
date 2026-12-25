import { LANGUAGE_STORAGE_KEY } from '../firstPaintRules';
import { isLanguage, type Language, pickLanguage } from './languages';

export { LANGUAGE_STORAGE_KEY };

// Storage can be blocked (private mode, site data off): the choice then lasts until the page closes.
function readSaved(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSaved(language: Language): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // The choice still holds for this page.
  }
}

function browserLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages;
}

function initialLanguage(): Language {
  const saved = readSaved();
  return saved !== null && isLanguage(saved) ? saved : pickLanguage(browserLanguages());
}

let current: Language = initialLanguage();
const listeners = new Set<() => void>();

/** The language the page is in now; word lookups read it when they are called. */
export function currentLanguage(): Language {
  return current;
}

export function chooseLanguage(next: Language): void {
  if (!isLanguage(next) || next === current) return;
  current = next;
  writeSaved(next);
  for (const listener of listeners) listener();
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the saved choice or the browser's again; tests call it after changing storage or `navigator.languages`. */
export function resetLanguage(): void {
  current = initialLanguage();
  for (const listener of listeners) listener();
}
