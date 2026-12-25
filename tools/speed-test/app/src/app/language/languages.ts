import { DEFAULT_LANGUAGE, RIGHT_TO_LEFT_LANGUAGES } from '../firstPaintRules';
import type { Words } from './folderWords';

/** A language code: the name of a file in `src/words/`, such as `en` or `ar`. */
export type Language = string;

export type Direction = 'ltr' | 'rtl';

const files = import.meta.glob<Words>('../../words/*.json', { eager: true, import: 'default' });

const codeOf = (path: string): Language => path.slice(path.lastIndexOf('/') + 1, -'.json'.length);

/** Every language the app offers, one per file in `src/words/`: English, Arabic, then the others by code. */
export const LANGUAGES: readonly Language[] = Object.keys(files)
  .map(codeOf)
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

function rank(code: Language): number {
  if (code === 'en') return 0;
  if (code === 'ar') return 1;
  return 2;
}

export { DEFAULT_LANGUAGE };

const RIGHT_TO_LEFT = new Set(RIGHT_TO_LEFT_LANGUAGES);

export function directionOf(language: Language): Direction {
  return RIGHT_TO_LEFT.has(language) ? 'rtl' : 'ltr';
}

export function isLanguage(value: unknown): boolean {
  return typeof value === 'string' && LANGUAGES.includes(value);
}

/** The first of the browser's preferred languages that the app offers (`ar-EG` counts as `ar`), else English. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const whole = tag.toLowerCase();
    if (isLanguage(whole)) return whole;
    const base = whole.split('-')[0];
    if (base !== undefined && isLanguage(base)) return base;
  }
  return DEFAULT_LANGUAGE;
}
