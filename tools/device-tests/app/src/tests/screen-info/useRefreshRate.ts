import { useEffect, useRef, useState } from 'react';
import { usePageCleanup } from '../../shared/usePageCleanup';

const MEASURE_MS = 1000;

/** A longer gap than this between two frames means the page was not drawn (covered window); that window's count would be far too low. */
const STALL_MS = 1500;

/** Rates that screens are sold at; a measure close to one of them is shown as that rate. */
const STANDARD_RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240, 360];

/** How far a measure may be from a standard rate, as a share of that rate, and still be shown as it. */
const SNAP_TOLERANCE = 0.04;

/** The nearest standard rate when the measure is within the tolerance of it, else the measure itself. */
export function snapToStandardRate(rate: number): number {
  const nearest = STANDARD_RATES.reduce((best, candidate) => (Math.abs(candidate - rate) < Math.abs(best - rate) ? candidate : best));
  return Math.abs(nearest - rate) / nearest <= SNAP_TOLERANCE ? nearest : rate;
}

export interface UseRefreshRateReturn {
  /** Frames per second of the latest finished window, rounded; null before the first one ends. */
  hz: number | null;
  /** The highest rate measured since the page opened, snapped to a standard rate; null before the first window ends. */
  highest: number | null;
}

/** Counts animation frames in back-to-back one-second windows while the page is open and visible. */
export function useRefreshRate(): UseRefreshRateReturn {
  const [hz, setHz] = useState<number | null>(null);
  const [highestMeasured, setHighestMeasured] = useState<number | null>(null);
  const frame = useRef<number | null>(null);

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  const measure = () => {
    stop();
    let start: number | null = null;
    let frames = 0;
    const tick = (now: number) => {
      if (start === null || now - start > STALL_MS) {
        start = now;
        frames = 0;
      } else {
        frames += 1;
        const elapsed = now - start;
        if (elapsed >= MEASURE_MS) {
          const rate = Math.round((frames * 1000) / elapsed);
          setHz(rate);
          setHighestMeasured((previous) => Math.max(previous ?? 0, rate));
          // The next window starts on this frame, so the shown rate stays until it ends.
          start = now;
          frames = 0;
        }
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  // Set when hiding the tab cut a measure short; the measure starts over once the tab is visible again.
  const interrupted = useRef(false);
  const latestMeasure = useRef(measure);
  useEffect(() => {
    latestMeasure.current = measure;
  });
  useEffect(() => {
    latestMeasure.current();
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || !interrupted.current) return;
      interrupted.current = false;
      latestMeasure.current();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  usePageCleanup(() => {
    if (frame.current !== null) interrupted.current = true;
    stop();
  });

  return { hz, highest: highestMeasured === null ? null : snapToStandardRate(highestMeasured) };
}
