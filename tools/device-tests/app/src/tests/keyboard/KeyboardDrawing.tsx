import { ScrollArea } from '@fenix/ui';
import { KeyCap, type KeyState } from './KeyCap';
import type { KeyboardLayout } from './layouts';
import type { LayoutMap } from './useLayoutMap';

export interface KeyboardDrawingProps {
  layout: KeyboardLayout;
  characters: LayoutMap;
  held: ReadonlySet<string>;
  pressed: ReadonlySet<string>;
}

function stateOf(code: string, held: ReadonlySet<string>, pressed: ReadonlySet<string>): KeyState {
  if (held.has(code)) return 'held';
  return pressed.has(code) ? 'pressed' : 'idle';
}

/** The narrowest the drawing is drawn; a narrower box scrolls it sideways so the key labels stay readable. */
const DRAWN_WIDTH = 960;

/**
 * The keyboard as it sits on the desk. Always left to right: keys keep their physical place in Arabic too.
 * A half key height is about two quarter widths, so the aspect ratio keeps keys roughly square.
 */
export function KeyboardDrawing({ layout, characters, held, pressed }: KeyboardDrawingProps) {
  return (
    <ScrollArea orientation="horizontal" dir="ltr" aria-hidden="true" data-testid="keyboard-scroll">
      <div
        dir="ltr"
        data-testid="keyboard-drawing"
        className="grid gap-0.5"
        style={{
          minWidth: DRAWN_WIDTH,
          gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
          aspectRatio: `${layout.columns} / ${layout.rows * 2}`,
        }}
      >
        {layout.keys.map((spot) => (
          <KeyCap key={`${spot.code}-${spot.x}-${spot.y}`} spot={spot} state={stateOf(spot.code, held, pressed)} layout={characters} />
        ))}
      </div>
    </ScrollArea>
  );
}
