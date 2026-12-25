/** The address the app is served under, ending in `/` (`/device-tests/`). */
export const BASE = import.meta.env.BASE_URL;

const ROUTE_CHANGE = 'device-tests:route';

/** The address of a test, or of the home page for `null`. */
export function hrefOf(id: string | null): string {
  return id === null ? BASE : `${BASE}${id}`;
}

/** The test id in `path`, or `null` for the home page and for any address outside the base. */
export function routeOf(path: string): string | null {
  if (!path.startsWith(BASE)) return null;
  const id = path.slice(BASE.length).split('/')[0] ?? '';
  if (id === '') return null;
  try {
    return decodeURIComponent(id);
  } catch {
    // A broken escape (`%E0%A4%A`) names no test; it then shows home with the not-found notice.
    return id;
  }
}

/** Opens a test, or the home page for `null`, as a new history entry. */
export function navigate(id: string | null): void {
  goTo(hrefOf(id));
}

/** Opens an address below the base as a new history entry. */
export function goTo(href: string): void {
  if (`${window.location.pathname}${window.location.search}` === href) return;
  window.history.pushState(null, '', href);
  window.dispatchEvent(new Event(ROUTE_CHANGE));
}

export function subscribeRoute(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(ROUTE_CHANGE, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(ROUTE_CHANGE, listener);
  };
}

export function currentPath(): string {
  return window.location.pathname;
}
