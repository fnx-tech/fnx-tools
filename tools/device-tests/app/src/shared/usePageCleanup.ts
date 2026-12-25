import { useEffect, useRef } from 'react';

/**
 * Calls `stop` when the page unmounts, the tab becomes hidden or the browser leaves the page (`pagehide`), so no camera,
 * sound or listener outlives the visit. `stop` runs at most once until the tab is visible again.
 */
export function usePageCleanup(stop: () => void): void {
  const latest = useRef(stop);
  useEffect(() => {
    latest.current = stop;
  });

  useEffect(() => {
    let stopped = false;
    const stopOnce = () => {
      if (stopped) return;
      stopped = true;
      latest.current();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') stopOnce();
      else stopped = false;
    };
    const handlePageShow = () => {
      stopped = false;
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', stopOnce);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', stopOnce);
      window.removeEventListener('pageshow', handlePageShow);
      stopOnce();
    };
  }, []);
}
