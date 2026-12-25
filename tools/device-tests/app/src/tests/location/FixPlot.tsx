import { Text } from '@fenix/ui';
import { formatNumber } from '../../shared';
import { niceLength, type Offset, offsetFrom } from './fixPlot';
import { locationWords as w } from './words';

export interface PlottedFix {
  /** Unique per fix, so two fixes at the same position stay two points. */
  id: number;
  coords: GeolocationCoordinates;
}

export interface FixPlotProps {
  /** Every fix in the order it arrived; the first is drawn at the centre. */
  fixes: readonly PlottedFix[];
}

const SIZE = 240;
const CENTRE = SIZE / 2;
const RADIUS = 100;
/** The smallest half-width the plot shows, in metres, so a still device does not fill the drawing with one dot. */
const MIN_EXTENT_METRES = 10;
const MARGIN = 1.2;
const EDGE = 12;

function direction(value: number, positive: string, negative: string): string {
  return w(value >= 0 ? positive : negative, { value: formatNumber(Math.abs(value)) });
}

/** The fixes as points at their offset in metres from the first one, with no map; north is always up. */
export function FixPlot({ fixes }: FixPlotProps) {
  const first = fixes[0]?.coords;
  const newest = fixes[fixes.length - 1]?.coords;
  if (!first || !newest) return null;

  const offsets: Offset[] = fixes.map((fix) => offsetFrom(first, fix.coords));
  const spread = Math.max(0, ...offsets.flatMap((offset) => [Math.abs(offset.east), Math.abs(offset.north)]));
  const extent = Math.max(MIN_EXTENT_METRES, spread * MARGIN);
  const pixelsPerMetre = RADIUS / extent;
  const barMetres = niceLength(extent / 2);
  const barPixels = barMetres * pixelsPerMetre;
  const last = offsets[offsets.length - 1] ?? { east: 0, north: 0 };

  const label = w('location.plot-alt', {
    east: direction(last.east, 'location.plot-east', 'location.plot-west'),
    north: direction(last.north, 'location.plot-north', 'location.plot-south'),
    accuracy: formatNumber(newest.accuracy),
  });

  return (
    <div className="flex flex-col gap-2">
      <Text as="p" tone="muted" size="sm">
        {w('location.plot-help')}
      </Text>
      <div dir="ltr" className="self-start">
        <svg role="img" aria-label={label} viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-60 max-w-full shrink-0">
          <rect x={0} y={0} width={SIZE} height={SIZE} rx={8} className="fill-surface-inset stroke-border" strokeWidth={1} />
          <line x1={CENTRE} x2={CENTRE} y1={0} y2={SIZE} className="stroke-border" strokeWidth={0.5} />
          <line x1={0} x2={SIZE} y1={CENTRE} y2={CENTRE} className="stroke-border" strokeWidth={0.5} />
          <circle
            data-testid="fix-accuracy"
            cx={CENTRE + last.east * pixelsPerMetre}
            cy={CENTRE - last.north * pixelsPerMetre}
            r={newest.accuracy * pixelsPerMetre}
            className="fill-primary/15 stroke-primary"
            strokeWidth={1}
          />
          {offsets.map((offset, index) => (
            <circle
              key={fixes[index]?.id}
              data-testid="fix-point"
              cx={CENTRE + offset.east * pixelsPerMetre}
              cy={CENTRE - offset.north * pixelsPerMetre}
              r={index === offsets.length - 1 ? 4 : 2.5}
              className={index === offsets.length - 1 ? 'fill-primary' : 'fill-text-muted'}
            />
          ))}
          <text x={CENTRE} y={16} textAnchor="middle" fontSize={11} className="fill-text-muted">
            {w('location.plot-north-mark')}
          </text>
          <line
            data-testid="scale-bar"
            x1={EDGE}
            x2={EDGE + barPixels}
            y1={SIZE - EDGE}
            y2={SIZE - EDGE}
            className="stroke-text-muted"
            strokeWidth={2}
          />
          <text x={EDGE} y={SIZE - EDGE - 6} fontSize={11} className="fill-text-muted">
            {w('location.metres', { value: formatNumber(barMetres) })}
          </text>
        </svg>
      </div>
    </div>
  );
}
