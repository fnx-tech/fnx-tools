import { Text } from '@fenix/ui';
import { formatNumber } from '../../shared';
import type { WheelDirection, WheelReading } from './useMouseTest';
import { mouseWords } from './words';

export interface WheelReadoutProps {
  counts: Readonly<Record<WheelDirection, number>>;
  last: WheelReading | null;
}

const DIRECTIONS: readonly WheelDirection[] = ['up', 'down', 'left', 'right'];

/** The last wheel turn with its delta, and how many turns went each way. Left and right are the physical ones. */
export function WheelReadout({ counts, last }: WheelReadoutProps) {
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      {last ? (
        <div className="flex flex-wrap gap-4">
          <Text weight="semibold">{mouseWords('mouse.wheel.last', { direction: mouseWords(`mouse.wheel.${last.direction}`) })}</Text>
          <Text tone="muted">{mouseWords('mouse.wheel.delta')}</Text>
          <Text numeric dir="ltr">
            {mouseWords('mouse.wheel.delta-value', { value: formatNumber(last.delta, { maxDecimals: 3 }) })}
          </Text>
        </div>
      ) : (
        <Text tone="muted">{mouseWords('mouse.wheel.none')}</Text>
      )}
      <dl className="flex flex-wrap gap-4">
        {DIRECTIONS.map((direction) => (
          <div key={direction} className="flex gap-1">
            <Text as="dt" tone="muted">
              {mouseWords(`mouse.wheel.${direction}`)}
            </Text>
            <Text as="dd" numeric dir="ltr">
              {formatNumber(counts[direction])}
            </Text>
          </div>
        ))}
      </dl>
    </div>
  );
}
