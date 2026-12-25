import { CLIP_LEVEL, loudness } from '../../shared/loudness';

export interface TakeWaveProps {
  /** The loudest moment of each 50 milliseconds of the recording, from 0 to 1, in the order they were heard. */
  peaks: readonly number[];
  /** What the drawing shows, read by screen readers in its place. */
  label: string;
}

/** At most this many bars, so a minute's recording still draws as a readable wave. */
const MOST_BARS = 160;
/** Silence still draws a short bar, so the wave reads as one line; out of the drawing's height of 100. */
const MIN_BAR = 3;

interface Bar {
  /** The place of the bar's first peak in `peaks`, which also names the bar. */
  start: number;
  peak: number;
}

/** Groups `peaks` into at most `MOST_BARS` bars, each the loudest of its group. */
function barsOf(peaks: readonly number[]): Bar[] {
  const size = Math.max(1, Math.ceil(peaks.length / MOST_BARS));
  const bars: Bar[] = [];
  for (let start = 0; start < peaks.length; start += size) bars.push({ start, peak: Math.max(...peaks.slice(start, start + size)) });
  return bars;
}

/** A whole recording drawn as a still wave, read from the start side, with clipped moments in the error colour. */
export function TakeWave({ peaks, label }: TakeWaveProps) {
  const bars = barsOf(peaks);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${Math.max(1, bars.length) * 3} 100`}
      preserveAspectRatio="none"
      className="block h-16 w-full rtl:-scale-x-100"
    >
      {bars.map(({ start, peak }, index) => {
        const height = Math.max(MIN_BAR, loudness(peak) * 92);
        return (
          <rect
            key={start}
            x={index * 3}
            y={(100 - height) / 2}
            width={2}
            height={height}
            className={peak >= CLIP_LEVEL ? 'fill-status-error' : 'fill-primary-text'}
          />
        );
      })}
    </svg>
  );
}
