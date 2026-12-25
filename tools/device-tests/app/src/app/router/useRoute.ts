import { useSyncExternalStore } from 'react';
import { currentPath, routeOf, subscribeRoute } from './routes';

/** The address now shown; it follows links, `navigate`, back and forward. */
export function useCurrentPath(): string {
  return useSyncExternalStore(subscribeRoute, currentPath);
}

/** The test id in the address, or `null` on the home page. An id no test has is returned as it is. */
export function useRoute(): string | null {
  return routeOf(useCurrentPath());
}
