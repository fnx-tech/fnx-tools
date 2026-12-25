import type { MouseButtonName } from './useMouseTest';
import { mouseWords } from './words';

export interface MouseDrawingProps {
  held: ReadonlySet<MouseButtonName>;
}

/** Each drawn part, in a 100 by 160 box; back and forward sit on the left side, where most mice have them. */
const PARTS: Record<MouseButtonName, string> = {
  left: 'M50 8 C26 8 12 24 12 48 L12 62 L48 62 L48 8 Z',
  right: 'M52 8 L52 62 L88 62 L88 48 C88 24 74 8 52 8 Z',
  middle: 'M44 20 a6 6 0 0 1 12 0 L56 42 a6 6 0 0 1 -12 0 Z',
  forward: 'M4 72 a3 3 0 0 1 6 0 L10 88 a3 3 0 0 1 -6 0 Z',
  back: 'M4 96 a3 3 0 0 1 6 0 L10 112 a3 3 0 0 1 -6 0 Z',
};

/**
 * A mouse whose buttons light while held. Always drawn left to right: its left button is the physical one.
 */
export function MouseDrawing({ held }: MouseDrawingProps) {
  return (
    <div dir="ltr" data-testid="mouse-drawing" className="flex justify-center">
      <svg viewBox="0 0 100 160" role="img" aria-label={mouseWords('mouse.drawing')} className="h-48 w-auto">
        <path
          d="M12 48 C12 24 26 8 50 8 C74 8 88 24 88 48 L88 112 C88 138 72 152 50 152 C28 152 12 138 12 112 Z"
          className="fill-surface-inset stroke-border"
          strokeWidth={2}
        />
        {(Object.keys(PARTS) as MouseButtonName[]).map((name) => (
          <path
            key={name}
            d={PARTS[name]}
            data-testid={`mouse-button-${name}`}
            data-held={held.has(name)}
            className={held.has(name) ? 'fill-primary stroke-primary' : 'fill-surface stroke-border'}
            strokeWidth={2}
          />
        ))}
      </svg>
    </div>
  );
}
