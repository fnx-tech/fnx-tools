import { Card, Text } from '@fenix/ui';
import { isApplePlatform } from './applePlatform';
import type { CapLabel, KeySpot } from './layouts';
import type { LayoutMap } from './useLayoutMap';

export type KeyState = 'idle' | 'held' | 'pressed';

export interface KeyCapProps {
  spot: KeySpot;
  state: KeyState;
  layout: LayoutMap;
}

const LOOK: Record<KeyState, { tone?: 'info' | 'success'; fill: string }> = {
  idle: { fill: 'bg-surface' },
  held: { tone: 'info', fill: 'bg-status-info-soft' },
  pressed: { tone: 'success', fill: 'bg-status-success-soft' },
};

function capText(label: CapLabel, layout: LayoutMap, code: string): string {
  if (label.kind === 'meta') return isApplePlatform() ? '⌘ Cmd' : 'Win';
  if (label.kind === 'text') return label.text;
  return layout.get(code)?.toLocaleUpperCase() ?? label.en;
}

/** One key of the drawing, placed on its grid spot; lit while held, marked once pressed. */
export function KeyCap({ spot, state, layout }: KeyCapProps) {
  return (
    <Card
      variant="flat"
      tone={LOOK[state].tone}
      data-code={spot.code}
      data-row={spot.y}
      data-state={state}
      className={`flex min-w-0 items-center justify-center overflow-hidden p-0.5 text-center ${LOOK[state].fill}`}
      style={{ gridColumn: `${spot.x + 1} / span ${spot.w}`, gridRow: `${spot.y + 1} / span ${spot.h}` }}
    >
      {spot.part ? null : (
        <Text as="span" size="xs">
          {capText(spot.label, layout, spot.code)}
        </Text>
      )}
    </Card>
  );
}
