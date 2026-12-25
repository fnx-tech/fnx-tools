import { Text } from '@fenix/ui';
import { formatNumber } from '../../shared';
import type { PadButton } from './useGamepads';
import { gamepadWords } from './words';

export interface StandardPadDrawingProps {
  buttons: PadButton[];
}

type Part =
  | { key: string; kind: 'circle'; cx: number; cy: number; r: number }
  | { key: string; kind: 'rect'; x: number; y: number; w: number; h: number };

/** Button index to drawn part, in the W3C standard mapping order (0 to 16), in a 200 by 130 box. */
const PARTS: Part[] = [
  { key: 'gamepad.button.bottom', kind: 'circle', cx: 150, cy: 66, r: 7 },
  { key: 'gamepad.button.right', kind: 'circle', cx: 164, cy: 52, r: 7 },
  { key: 'gamepad.button.left', kind: 'circle', cx: 136, cy: 52, r: 7 },
  { key: 'gamepad.button.top', kind: 'circle', cx: 150, cy: 38, r: 7 },
  { key: 'gamepad.button.left-bumper', kind: 'rect', x: 28, y: 14, w: 36, h: 8 },
  { key: 'gamepad.button.right-bumper', kind: 'rect', x: 136, y: 14, w: 36, h: 8 },
  { key: 'gamepad.button.left-trigger', kind: 'rect', x: 34, y: 2, w: 24, h: 10 },
  { key: 'gamepad.button.right-trigger', kind: 'rect', x: 142, y: 2, w: 24, h: 10 },
  { key: 'gamepad.button.select', kind: 'rect', x: 80, y: 46, w: 12, h: 6 },
  { key: 'gamepad.button.start', kind: 'rect', x: 108, y: 46, w: 12, h: 6 },
  { key: 'gamepad.button.left-stick', kind: 'circle', cx: 74, cy: 82, r: 10 },
  { key: 'gamepad.button.right-stick', kind: 'circle', cx: 126, cy: 82, r: 10 },
  { key: 'gamepad.button.dpad-up', kind: 'rect', x: 45, y: 34, w: 10, h: 12 },
  { key: 'gamepad.button.dpad-down', kind: 'rect', x: 45, y: 58, w: 10, h: 12 },
  { key: 'gamepad.button.dpad-left', kind: 'rect', x: 33, y: 47, w: 12, h: 10 },
  { key: 'gamepad.button.dpad-right', kind: 'rect', x: 55, y: 47, w: 12, h: 10 },
  { key: 'gamepad.button.home', kind: 'circle', cx: 100, cy: 66, r: 6 },
];

/**
 * A standard controller whose buttons fill by how far they are pressed. Always drawn left to right: its left side is
 * the physical one.
 */
export function StandardPadDrawing({ buttons }: StandardPadDrawingProps) {
  // Buttons past the drawn ones, such as a DualSense touchpad (17), are listed by number under the drawing.
  const extra = buttons.slice(PARTS.length).map((button, offset) => ({
    number: PARTS.length + offset,
    value: button.value,
  }));
  return (
    <figure dir="ltr" className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 200 130" aria-label={gamepadWords('gamepad.drawing')} className="h-56 w-auto">
        <path
          d="M40 24 L160 24 C182 24 196 44 196 74 C196 108 184 124 168 124 C154 124 146 104 132 98 L68 98 C54 104 46 124 32 124 C16 124 4 108 4 74 C4 44 18 24 40 24 Z"
          className="fill-surface-inset stroke-border"
          strokeWidth={2}
        />
        {PARTS.map((part, index) => {
          const button = buttons[index];
          if (!button) return null;
          const lit = button.pressed || button.value > 0;
          const shared = {
            role: 'img',
            'aria-label': gamepadWords('gamepad.button-value', { name: gamepadWords(part.key), percent: formatNumber(button.value * 100) }),
            'data-lit': lit,
            className: lit ? 'fill-primary stroke-primary' : 'fill-surface stroke-border',
            fillOpacity: lit ? 0.3 + 0.7 * button.value : 1,
            strokeWidth: 1.5,
          };
          return part.kind === 'circle' ? (
            <circle key={part.key} cx={part.cx} cy={part.cy} r={part.r} {...shared} />
          ) : (
            <rect key={part.key} x={part.x} y={part.y} width={part.w} height={part.h} rx={2} {...shared} />
          );
        })}
      </svg>
      {extra.length > 0 && (
        <figcaption dir="auto" className="flex flex-wrap justify-center gap-x-4">
          {extra.map(({ number, value }) => (
            <Text key={number} as="span" size="sm" data-lit={value > 0}>
              {gamepadWords('gamepad.button-value', {
                name: gamepadWords('gamepad.raw.button', { number: formatNumber(number) }),
                percent: formatNumber(value * 100),
              })}
            </Text>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
