import { Text } from '@fenix/ui';
import { formatNumber } from '../../shared';
import { gamepadWords } from './words';

export interface StickDrawingProps {
  nameKey: string;
  x: number;
  y: number;
}

/** Readings inside this distance from the centre are what most games ignore as stick drift. */
export const DEAD_ZONE = 0.1;

const RADIUS = 40;

/** One stick: its full travel, the dead-zone circle and the current position. */
export function StickDrawing({ nameKey, x, y }: StickDrawingProps) {
  const label = gamepadWords('gamepad.stick-value', {
    name: gamepadWords(nameKey),
    x: formatNumber(x, { decimals: 2 }),
    y: formatNumber(y, { decimals: 2 }),
  });
  return (
    <figure dir="ltr" className="flex flex-col items-center gap-2">
      <svg viewBox="-50 -50 100 100" role="img" aria-label={label} className="h-32 w-32">
        <circle r={RADIUS} className="fill-surface-inset stroke-border" strokeWidth={2} />
        <circle r={RADIUS * DEAD_ZONE} className="fill-none stroke-text-muted" strokeDasharray="2 2" strokeWidth={1} />
        <line x1={-RADIUS} x2={RADIUS} className="stroke-border" strokeWidth={0.5} />
        <line y1={-RADIUS} y2={RADIUS} className="stroke-border" strokeWidth={0.5} />
        <circle cx={x * RADIUS} cy={y * RADIUS} r={6} className="fill-primary" />
      </svg>
      <figcaption className="flex flex-col items-center">
        <Text as="span" size="sm">
          {gamepadWords(nameKey)}
        </Text>
        <Text as="span" size="sm" numeric dir="ltr">
          {formatNumber(x, { decimals: 2 })}, {formatNumber(y, { decimals: 2 })}
        </Text>
      </figcaption>
    </figure>
  );
}
