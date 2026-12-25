import { useEffect, useSyncExternalStore } from 'react';
import { chooseLanguage, currentLanguage, subscribeLanguage } from './languageStore';
import { type Direction, directionOf, type Language } from './languages';

export interface UseLanguageReturn {
  language: Language;
  direction: Direction;
  /** Saves the choice in this browser; every page follows at once. */
  setLanguage: (next: Language) => void;
}

/** The current language: the saved choice, else the browser's, else English. Keeps `lang` and `dir` on the document in step. */
export function useLanguage(): UseLanguageReturn {
  const language = useSyncExternalStore(subscribeLanguage, currentLanguage);
  const direction = directionOf(language);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);

  return { language, direction, setLanguage: chooseLanguage };
}
