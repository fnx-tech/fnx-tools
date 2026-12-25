import { COUNTRIES, DEFAULT_COUNTRY } from '../speed/countries';

export const CHOICES_STORAGE_KEY = 'speed-test.choices';

export interface Choices {
  /** The last country chosen under "Test another location". */
  country: string;
  skipAbroad: boolean;
}

function defaults(): Choices {
  return { country: DEFAULT_COUNTRY, skipAbroad: false };
}

/** The saved country choice and Nearby only switch; the defaults for anything missing, unreadable or no longer offered. */
export function loadChoices(): Choices {
  try {
    const raw = window.localStorage.getItem(CHOICES_STORAGE_KEY);
    if (raw === null) return defaults();
    const saved: unknown = JSON.parse(raw);
    if (typeof saved !== 'object' || saved === null) return defaults();
    const country: unknown = Reflect.get(saved, 'country');
    const skipAbroad: unknown = Reflect.get(saved, 'skipAbroad');
    return {
      country: typeof country === 'string' && COUNTRIES.some((entry) => entry.code === country) ? country : DEFAULT_COUNTRY,
      skipAbroad: skipAbroad === true,
    };
  } catch {
    return defaults();
  }
}

export function saveChoices(choices: Choices): void {
  try {
    window.localStorage.setItem(CHOICES_STORAGE_KEY, JSON.stringify(choices));
  } catch {
    // Storage can be blocked; the choice then lasts until the page closes.
  }
}
