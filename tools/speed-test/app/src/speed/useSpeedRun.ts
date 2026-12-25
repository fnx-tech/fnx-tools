import { useEffect, useSyncExternalStore } from 'react';
import type { SpeedRun, StartOptions } from './runState';
import { getRun, startExtra, startRun, stopRun, subscribeRun } from './runStore';

export interface UseSpeedRunReturn {
  run: SpeedRun;
  start: (options: StartOptions) => void;
  /** Runs the far test against one more country (ISO code); does nothing while a test runs. */
  startExtra: (country: string) => void;
  stop: () => void;
}

/** Stops the run when the tab is hidden (the browser slows a hidden tab's timers and connections) or the browser leaves the page. */
function useStopWhenLeft(): void {
  useEffect(() => {
    const stopIfHidden = () => {
      if (document.visibilityState === 'hidden') stopRun();
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    window.addEventListener('pagehide', stopRun);
    return () => {
      document.removeEventListener('visibilitychange', stopIfHidden);
      window.removeEventListener('pagehide', stopRun);
    };
  }, []);
}

/** The current run and the buttons that drive it. */
export function useSpeedRun(): UseSpeedRunReturn {
  const run = useSyncExternalStore(subscribeRun, getRun);
  useStopWhenLeft();
  return { run, start: (options) => startRun(options), startExtra: (country) => startExtra(country), stop: stopRun };
}
