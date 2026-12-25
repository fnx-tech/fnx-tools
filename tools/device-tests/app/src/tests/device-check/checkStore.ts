import type { CheckEntry } from './checkResults';

export interface SavedCheck {
  ticked: readonly string[];
  /** The ids of the tests the page offered when this was saved, so a test added since is told from one left unticked. */
  offered: readonly string[];
  results: Readonly<Record<string, CheckEntry>>;
  notes: Readonly<Record<string, string>>;
  /** Whether Run checks has been pressed, so the button reads "Run again". */
  ran: boolean;
}

export const CHECK_STORAGE_KEY = 'device-tests.device-check';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The check kept for this tab; `null` when none was kept or storage is blocked or holds something else. */
export function loadCheck(): SavedCheck | null {
  try {
    const raw = window.sessionStorage.getItem(CHECK_STORAGE_KEY);
    if (raw === null) return null;
    const found: unknown = JSON.parse(raw);
    if (
      !isRecord(found) ||
      !Array.isArray(found.ticked) ||
      !Array.isArray(found.offered) ||
      !isRecord(found.results) ||
      !isRecord(found.notes)
    ) {
      return null;
    }
    // The fields are checked above; the entries inside them are trusted from this app's own earlier write.
    return found as unknown as SavedCheck;
  } catch {
    return null;
  }
}

// Storage can be blocked (private mode, site data off): the check then lasts until the page is left.
export function saveCheck(check: SavedCheck): void {
  try {
    window.sessionStorage.setItem(CHECK_STORAGE_KEY, JSON.stringify(check));
  } catch {
    // The check still holds while this page is open.
  }
}
