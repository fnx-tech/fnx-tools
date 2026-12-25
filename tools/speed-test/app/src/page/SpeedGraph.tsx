import type { SpeedSample } from '../speed/runState';

export interface SpeedGraphProps {
  samples: readonly SpeedSample[];
  /** The speed at the top of the box; the same for both tests, so their lines compare by height. */
  top: number;
  /** `lg` under the download figure, `sm` under the upload figure. */
  size: 'lg' | 'sm';
}

const WIDTH = 100;
const HEIGHT = 40;
/** Keeps the line's stroke inside the box. */
const MARGIN = 2;
const BASE = HEIGHT - MARGIN;

const HEIGHTS: Record<SpeedGraphProps['size'], string> = {
  lg: 'h-8 sm:h-12',
  sm: 'h-5 sm:h-8',
};

/** The highest speed in any of the given sample lists; 0 when they are empty. */
export function topSpeed(...lists: ReadonlyArray<readonly SpeedSample[]>): number {
  return Math.max(0, ...lists.flatMap((samples) => samples.map((sample) => sample.mbps)));
}

function pointsOf(samples: readonly SpeedSample[], top: number): string[] | null {
  const span = samples.at(-1)?.seconds ?? 0;
  if (samples.length < 2 || span <= 0 || top <= 0) return null;
  return samples.map((sample) => {
    const x = (sample.seconds / span) * WIDTH;
    const y = BASE - (Math.min(sample.mbps, top) / top) * (HEIGHT - 2 * MARGIN);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
}

/** One figure's speed over time, drawn under its number. */
export function SpeedGraph({ samples, top, size }: SpeedGraphProps) {
  const points = pointsOf(samples, top);
  return (
    // The number is written above the graph; the graph only shows the shape of the run.
    <svg
      aria-hidden="true"
      data-slot="speed-graph"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      className={`w-full rtl:-scale-x-100 ${HEIGHTS[size]}`}
    >
      <line x1={0} y1={BASE} x2={WIDTH} y2={BASE} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {points && (
        <>
          <polygon
            points={[`0,${BASE}`, ...points, `${WIDTH},${BASE}`].join(' ')}
            className="fill-primary-text"
            fillOpacity={0.12}
            data-slot="speed-graph-area"
          />
          <polyline
            points={points.join(' ')}
            fill="none"
            className="stroke-primary-text"
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}
