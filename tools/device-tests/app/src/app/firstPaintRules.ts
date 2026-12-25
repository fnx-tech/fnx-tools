/** Facts the stores and the inline script in `index.html` both rely on; plain values only, because the build reads this file too. */

export const THEME_STORAGE_KEY = 'device-tests.theme';

export const LANGUAGE_STORAGE_KEY = 'device-tests.language';

export const DEFAULT_LANGUAGE = 'en';

export const RIGHT_TO_LEFT_LANGUAGES: readonly string[] = ['ar', 'ckb', 'fa', 'he', 'ur'];
