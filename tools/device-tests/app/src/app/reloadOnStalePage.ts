const RELOADED_AT_KEY = 'device-tests.stale-reload';

/** A second automatic reload inside this many milliseconds is a loop, not a new build. */
const RELOAD_GAP_MS = 10_000;

function reloadedRecently(now: number): boolean {
  try {
    const at = Number(window.sessionStorage.getItem(RELOADED_AT_KEY));
    return Number.isFinite(at) && now - at < RELOAD_GAP_MS;
  } catch {
    // Storage is blocked: no record of an earlier reload, so the guard cannot work.
    return true;
  }
}

function markReloaded(now: number): void {
  try {
    window.sessionStorage.setItem(RELOADED_AT_KEY, String(now));
  } catch {
    // Nothing to record; `reloadedRecently` already refused.
  }
}

/**
 * Reloads once when Vite reports that a page file of an older build is gone (`vite:preloadError`), so a tab left open across a new build recovers by itself.
 * Without this the failed load stays cached in the lazy page and "try again" fails again. Returns the function that stops listening.
 */
export function reloadOnStalePage(reload: () => void = () => window.location.reload()): () => void {
  const handle = (event: Event) => {
    const now = Date.now();
    if (reloadedRecently(now)) return;
    event.preventDefault();
    markReloaded(now);
    reload();
  };
  window.addEventListener('vite:preloadError', handle);
  return () => window.removeEventListener('vite:preloadError', handle);
}
