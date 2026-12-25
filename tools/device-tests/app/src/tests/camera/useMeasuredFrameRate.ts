import { type RefObject, useEffect, useState } from 'react';

/**
 * Frames the video element actually shows per second, counted over each second; null until the first second ends,
 * and always null in a browser without `requestVideoFrameCallback`. Counting starts at the first frame of each new `stream`, so a
 * restart with another camera or size never shows the old figure.
 */
export function useMeasuredFrameRate(video: RefObject<HTMLVideoElement | null>, stream: MediaStream | null): number | null {
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    const element = video.current;
    if (stream === null || element === null || typeof element.requestVideoFrameCallback !== 'function') return;
    let frames = 0;
    let since: number | null = null;
    let handle = 0;
    const onFrame = (now: number) => {
      if (since === null) since = now;
      else {
        frames += 1;
        if (now - since >= 1000) {
          setRate(Math.round((frames * 1000) / (now - since)));
          frames = 0;
          since = now;
        }
      }
      handle = element.requestVideoFrameCallback(onFrame);
    };
    handle = element.requestVideoFrameCallback(onFrame);
    return () => {
      element.cancelVideoFrameCallback(handle);
      setRate(null);
    };
  }, [video, stream]);

  return rate;
}
