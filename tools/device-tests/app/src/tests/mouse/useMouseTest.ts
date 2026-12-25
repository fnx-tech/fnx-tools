import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { usePageCleanup } from '../../shared';

export type MouseButtonName = 'left' | 'middle' | 'right' | 'back' | 'forward';
export type WheelDirection = 'up' | 'down' | 'left' | 'right';

/** In the order of `PointerEvent.button` (0 to 4). */
export const MOUSE_BUTTONS: readonly MouseButtonName[] = ['left', 'middle', 'right', 'back', 'forward'];

/** The bit of `PointerEvent.buttons` for each `button`; middle and right swap places between the two. */
const BUTTON_BITS: Record<MouseButtonName, number> = { left: 1, right: 2, middle: 4, back: 8, forward: 16 };

/** Windows' default double-click time; a second press of the same button within it is a double-click. */
const DOUBLE_CLICK_MS = 500;

/** Points kept in the pointer trail, oldest first. */
const TRAIL_LENGTH = 60;

export interface ButtonCount {
  clicks: number;
  doubleClicks: number;
}

export interface WheelReading {
  direction: WheelDirection;
  /** In pixels. */
  delta: number;
}

/** A point of the trail, in percent of the test area's width and height. */
export interface TrailPoint {
  x: number;
  y: number;
}

export interface UseMouseTestReturn {
  areaRef: RefObject<HTMLDivElement | null>;
  held: ReadonlySet<MouseButtonName>;
  counts: Readonly<Record<MouseButtonName, ButtonCount>>;
  wheelCounts: Readonly<Record<WheelDirection, number>>;
  /** `null` until the wheel is turned inside the area. */
  lastWheel: WheelReading | null;
  /** Milliseconds between the two presses of the last double-click; `null` before the first. */
  doubleClickMs: number | null;
  trail: readonly TrailPoint[];
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  reset: () => void;
}

function emptyCounts(): Record<MouseButtonName, ButtonCount> {
  return {
    left: { clicks: 0, doubleClicks: 0 },
    middle: { clicks: 0, doubleClicks: 0 },
    right: { clicks: 0, doubleClicks: 0 },
    back: { clicks: 0, doubleClicks: 0 },
    forward: { clicks: 0, doubleClicks: 0 },
  };
}

const NO_WHEEL: Record<WheelDirection, number> = { up: 0, down: 0, left: 0, right: 0 };

/** Pixels per unit of `WheelEvent.deltaMode` 0 (pixels), 1 (lines) and 2 (pages), so every browser reports one wheel alike. */
const PIXELS_PER_DELTA_UNIT = [1, 16, 100];

function wheelReadingOf(event: WheelEvent): WheelReading | null {
  const scale = PIXELS_PER_DELTA_UNIT[event.deltaMode] ?? 1;
  const deltaX = event.deltaX * scale;
  const deltaY = event.deltaY * scale;
  if (Math.abs(deltaY) >= Math.abs(deltaX) && deltaY !== 0) {
    return { direction: deltaY > 0 ? 'down' : 'up', delta: deltaY };
  }
  if (deltaX !== 0) return { direction: deltaX > 0 ? 'right' : 'left', delta: deltaX };
  return null;
}

/** Buttons, wheel and trail of the pointer inside the test area; the listeners live on the area only. */
export function useMouseTest(): UseMouseTestReturn {
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [held, setHeld] = useState<ReadonlySet<MouseButtonName>>(new Set());
  const [counts, setCounts] = useState(emptyCounts);
  const [wheelCounts, setWheelCounts] = useState(NO_WHEEL);
  const [lastWheel, setLastWheel] = useState<WheelReading | null>(null);
  const [doubleClickMs, setDoubleClickMs] = useState<number | null>(null);
  const [trail, setTrail] = useState<readonly TrailPoint[]>([]);
  // The last press of each button, kept out of state so two presses in one frame both see it.
  const lastPress = useRef<Partial<Record<MouseButtonName, number>>>({});

  const press = (name: MouseButtonName) => {
    const now = performance.now();
    const previous = lastPress.current[name];
    const isDouble = previous !== undefined && now - previous <= DOUBLE_CLICK_MS;
    // A third quick press starts a new pair instead of making a second double-click.
    lastPress.current[name] = isDouble ? undefined : now;
    if (isDouble) setDoubleClickMs(Math.round(now - previous));
    setCounts((current) => ({
      ...current,
      [name]: { clicks: current[name].clicks + 1, doubleClicks: current[name].doubleClicks + (isDouble ? 1 : 0) },
    }));
    setHeld((current) => new Set(current).add(name));
  };

  const release = (name: MouseButtonName) => {
    setHeld((current) => {
      const next = new Set(current);
      next.delete(name);
      return next;
    });
  };

  const addTrailPoint = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const point = { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
    setTrail((current) => [...current.slice(-(TRAIL_LENGTH - 1)), point]);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const name = MOUSE_BUTTONS[event.button];
    if (!name) return;
    // Back and forward would otherwise leave the page in some browsers.
    if (name === 'back' || name === 'forward') event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    press(name);
  };

  // A button pressed or released while another is held arrives as a move with `button` set (pointer events "chorded buttons").
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    addTrailPoint(event);
    const name = MOUSE_BUTTONS[event.button];
    if (!name) return;
    if (event.buttons & BUTTON_BITS[name]) press(name);
    else release(name);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const name = MOUSE_BUTTONS[event.button];
    if (name) release(name);
  };

  // A button released while the window is out of focus or the tab hidden never sends its pointerup.
  const releaseAll = () => setHeld(new Set());
  usePageCleanup(releaseAll);
  useEffect(() => {
    window.addEventListener('blur', releaseAll);
    return () => window.removeEventListener('blur', releaseAll);
  });

  // Native listeners: React's wheel listener is passive, so it could not keep the page from scrolling.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const reading = wheelReadingOf(event);
      if (!reading) return;
      setLastWheel(reading);
      setWheelCounts((current) => ({ ...current, [reading.direction]: current[reading.direction] + 1 }));
    };
    const blockMenu = (event: Event) => event.preventDefault();
    // Windows starts the browser's autoscroll on a middle press.
    const blockAutoscroll = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault();
    };
    const blockHistoryButtons = (event: MouseEvent) => {
      if (event.button === 3 || event.button === 4) event.preventDefault();
    };
    area.addEventListener('wheel', onWheel, { passive: false });
    area.addEventListener('contextmenu', blockMenu);
    area.addEventListener('mousedown', blockAutoscroll);
    area.addEventListener('mouseup', blockHistoryButtons);
    area.addEventListener('auxclick', blockHistoryButtons);
    return () => {
      area.removeEventListener('wheel', onWheel);
      area.removeEventListener('contextmenu', blockMenu);
      area.removeEventListener('mousedown', blockAutoscroll);
      area.removeEventListener('mouseup', blockHistoryButtons);
      area.removeEventListener('auxclick', blockHistoryButtons);
    };
  }, []);

  const reset = () => {
    lastPress.current = {};
    setHeld(new Set());
    setCounts(emptyCounts());
    setWheelCounts(NO_WHEEL);
    setLastWheel(null);
    setDoubleClickMs(null);
    setTrail([]);
  };

  return {
    areaRef,
    held,
    counts,
    wheelCounts,
    lastWheel,
    doubleClickMs,
    trail,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    reset,
  };
}
