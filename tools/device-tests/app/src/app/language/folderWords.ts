import { currentLanguage } from './languageStore';

/** A words file: key to text, `{name}` marking where a value goes. */
export type Words = Readonly<Record<string, string>>;

/** The text of `key` in the current language; `{name}` in it is replaced by `values.name`. */
export type WordLookup = (key: string, values?: Readonly<Record<string, string | number>>) => string;

/**
 * The words of one folder: `en` is its `words/en.json`, `otherLanguages` its other files by language code (`{ ar }`).
 * A key the current language lacks shows in English; a key English lacks shows as the key itself (UI-W3b).
 * The lookup reads the language when it is called; the frame renders the page again when the language changes.
 */
export function folderWords(en: Words, otherLanguages: Readonly<Record<string, Words>>): WordLookup {
  return (key, values = {}) => {
    const text = otherLanguages[currentLanguage()]?.[key] ?? en[key] ?? key;
    return Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text);
  };
}
