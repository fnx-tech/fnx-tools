import { Text } from '@fenix/ui';
import { appWords } from '../app/language/appWords';
import { formatNumber } from '../shared/formatNumber';
import { dialPosition, GAUGE_MARKS } from './gaugeScale';
import { type FigureUnit, formatFigure } from './resultFigures';

export interface SpeedGaugeProps {
  /** The figure being measured, in `unit`; null before its first reading or when the step measures none. */
  value: number | null;
  unit: FigureUnit;
  /** What is being measured, as "Download"; or what the step does when it measures no figure. */
  label: string;
}

// The drawing's own units; the dial's centre sits 120 down, so the open foot of the arc is cut off at 200.
const WIDTH = 240;
const HEIGHT = 200;
const CENTRE = 120;
const RADIUS = 92;
const MARK_RADIUS = 68;
/** The dial runs clockwise from the lower left (135° from the right-hand side) through 270°. */
const START = 135;
const SWEEP = 270;

function pointAt(degrees: number, radius: number): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  return { x: CENTRE + radius * Math.cos(radians), y: CENTRE + radius * Math.sin(radians) };
}

const ARC_START = pointAt(START, RADIUS);
const ARC_END = pointAt(START + SWEEP, RADIUS);
const ARC = `M ${ARC_START.x} ${ARC_START.y} A ${RADIUS} ${RADIUS} 0 1 1 ${ARC_END.x} ${ARC_END.y}`;

const MARKS = GAUGE_MARKS.map((mark, index) => ({
  mark,
  ...pointAt(START + (index / (GAUGE_MARKS.length - 1)) * SWEEP, MARK_RADIUS),
}));

/** Eases the arc and its end dot to each new reading; with reduced motion they jump. */
const EASE = 'duration-500 ease-out motion-reduce:transition-none';

/**
 * The live figure on a dial: the arc fills to the speed on the half-decade scale of `gaugeScale`, the number sits in its
 * middle with the unit under it. A delay is shown as a number with the arc left empty. The dial reads clockwise in both
 * directions of text, as a meter does. The drawing is hidden from screen readers; the page says the figures in words.
 */
export function SpeedGauge({ value, unit, label }: SpeedGaugeProps) {
  const position = unit === 'mbps' && value !== null ? dialPosition(value) : 0;
  const angle = START + position * SWEEP;

  return (
    <div data-slot="speed-gauge" className="relative mx-auto w-full max-w-72 sm:max-w-96">
      <Text as="div" size="2xs" tone="muted" numeric>
        <svg aria-hidden="true" direction="ltr" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full">
          <path d={ARC} fill="none" className="stroke-border" strokeWidth={12} strokeLinecap="round" />
          <path
            d={ARC}
            fill="none"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={100 - position * 100}
            strokeWidth={12}
            strokeLinecap="round"
            data-slot="speed-gauge-fill"
            className={`stroke-primary-text transition-[stroke-dashoffset] ${EASE} ${position > 0 ? '' : 'opacity-0'}`}
          />
          <g
            data-slot="speed-gauge-dot"
            style={{ transform: `rotate(${angle}deg)` }}
            className={`origin-[50%_60%] transition-transform [transform-box:view-box] ${EASE} ${position > 0 ? '' : 'opacity-0'}`}
          >
            <circle cx={CENTRE + RADIUS} cy={CENTRE} r={9} className="fill-cards-surface stroke-primary-text" strokeWidth={4} />
          </g>
          <g className="fill-current">
            {MARKS.map(({ mark, x, y }) => (
              <text key={mark} x={x} y={y} textAnchor="middle" dominantBaseline="central">
                {formatNumber(mark)}
              </text>
            ))}
          </g>
        </svg>
      </Text>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 flex aspect-square flex-col items-center justify-center gap-1">
        <Text size="sm" weight="medium" tone="muted">
          {label}
        </Text>
        <Text size="5xl" weight="bold" fluid={false} numeric dir="ltr" tone={value === null ? 'muted' : undefined}>
          {value === null ? '—' : formatFigure(unit, value)}
        </Text>
        <Text size="sm" tone="muted">
          {appWords(unit === 'ms' ? 'unit.ms' : 'unit.mbps')}
        </Text>
      </div>
    </div>
  );
}
