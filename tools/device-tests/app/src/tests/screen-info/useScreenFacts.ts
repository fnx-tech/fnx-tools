import { useEffect, useState } from 'react';

export interface ScreenFacts {
  pixelRatio: number;
  /** `screen.width` and `screen.height`, in CSS pixels. */
  screenSize: { width: number; height: number };
  colourDepth: number | null;
  /** The widest `color-gamut` the screen matches; null when it matches none. */
  colourRange: 'rec2020' | 'p3' | 'srgb' | null;
  hdr: boolean;
  /** Null where the browser has no `screen.orientation`. */
  orientation: { type: string; angle: number } | null;
  touchPoints: number;
}

function colourRange(): ScreenFacts['colourRange'] {
  if (window.matchMedia('(color-gamut: rec2020)').matches) return 'rec2020';
  if (window.matchMedia('(color-gamut: p3)').matches) return 'p3';
  if (window.matchMedia('(color-gamut: srgb)').matches) return 'srgb';
  return null;
}

export function readFacts(): ScreenFacts {
  const orientation = window.screen.orientation;
  return {
    pixelRatio: window.devicePixelRatio,
    screenSize: { width: screen.width, height: screen.height },
    colourDepth: window.screen.colorDepth ?? null,
    colourRange: colourRange(),
    hdr: window.matchMedia('(dynamic-range: high)').matches,
    orientation: orientation ? { type: orientation.type, angle: orientation.angle } : null,
    touchPoints: navigator.maxTouchPoints ?? 0,
  };
}

/** What the browser reports about the screen, read again when the window resizes or turns. */
export function useScreenFacts(): ScreenFacts {
  const [facts, setFacts] = useState(readFacts);

  useEffect(() => {
    const update = () => setFacts(readFacts());
    const orientation = window.screen.orientation;
    window.addEventListener('resize', update);
    orientation?.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      orientation?.removeEventListener('change', update);
    };
  }, []);

  return facts;
}
