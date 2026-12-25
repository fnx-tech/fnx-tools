import { Card, Dialog, DialogContent, Outline } from '@fenix/ui';
import type { PointerEvent, ReactNode, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { FLASH_COLOURS } from './flashColours';
import { stuckPixelWords as w } from './words';

export interface FlasherProps {
  colourIndex: number;
  whole: boolean;
  /** The whole-screen colour element, which the page puts into the browser's full screen. */
  colourRef?: RefObject<HTMLDivElement | null>;
  /** No Fullscreen API on elements: the whole-screen colour runs in a Fenix dialog instead. */
  framed?: boolean;
  /** Shown over the whole-screen flash, where the page's own controls are covered. */
  children?: ReactNode;
  /** Given for a still colour: a tap or click on the colour asks for the next one. */
  onStep?: () => void;
}

/** The flashing colour: the whole screen, or a square that can be dragged over the stuck pixel. */
export function Flasher({ colourIndex, whole, colourRef, framed, children, onStep }: FlasherProps) {
  const colour = FLASH_COLOURS[colourIndex % FLASH_COLOURS.length] ?? FLASH_COLOURS[0];
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  const holdSurface = (node: HTMLDivElement | null) => {
    setSurface(node);
    if (colourRef) colourRef.current = node;
  };

  useEffect(() => {
    if (!surface || !onStep) return;
    const handleTap = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-slot="card"]')) return;
      onStep();
    };
    surface.addEventListener('pointerdown', handleTap);
    return () => surface.removeEventListener('pointerdown', handleTap);
  }, [surface, onStep]);

  if (whole) {
    const surfaceNode = (
      <div
        ref={holdSurface}
        data-testid="stuck-pixel-flasher"
        data-colour={colour.name}
        className="flex min-h-dvh items-end justify-center p-4"
        style={{ backgroundColor: colour.value }}
      >
        <Card className="flex flex-wrap items-center gap-3 p-2">{children}</Card>
      </div>
    );
    if (!framed) return surfaceNode;
    return (
      <Dialog open>
        <DialogContent size="full" hideCloseButton aria-label={w('stuck-pixel.mode.whole')}>
          {surfaceNode}
        </DialogContent>
      </Dialog>
    );
  }

  const handleDown = (event: PointerEvent<HTMLDivElement>) => {
    moved.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    grab.current = { x: event.clientX - offset.x, y: event.clientY - offset.y };
  };
  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!grab.current) return;
    moved.current = true;
    setOffset({ x: event.clientX - grab.current.x, y: event.clientY - grab.current.y });
  };
  const handleUp = () => {
    if (grab.current && !moved.current) onStep?.();
    grab.current = null;
  };

  return (
    <div
      role="img"
      aria-label={w('stuck-pixel.square')}
      data-testid="stuck-pixel-flasher"
      data-colour={colour.name}
      className="fixed top-1/2 start-1/2 -mt-16 -ms-16 z-(--layer-modal) size-32 cursor-move touch-none"
      style={{ backgroundColor: colour.value, transform: `translate(${offset.x}px, ${offset.y}px)` }}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={() => {
        grab.current = null;
      }}
    >
      <Outline className="pointer-events-none absolute inset-0" />
    </div>
  );
}
