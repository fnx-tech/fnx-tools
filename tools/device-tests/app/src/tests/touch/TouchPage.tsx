import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldLabel,
  Item,
  ItemEnd,
  ItemGroup,
  ItemTitle,
  Outline,
  Stack,
  Switch,
  Text,
} from '@fenix/ui';
import { Eraser, Maximize, Minimize } from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { formatNumber, formatPercent, NotSupportedPanel, NumberPhrase, supportOf, usePageCleanup } from '../../shared';
import { definition } from './definition';
import { touchWords as w } from './words';

const GRID_COLUMNS = 8;
const GRID_ROWS = 12;
/** Brand palette hues the trails cycle through; every brand sets each to read 3:1 on the page. */
const TRAIL_HUES = ['emerald', 'orange', 'pink', 'rose', 'teal'] as const;
const TRAIL_COLOURS = TRAIL_HUES.length;
const CELL_HUE = 'orange';
const MAX_TRAIL_POINTS = 2000;
const MAX_DONE_TRAILS = 60;

/** Fenix palette tokens hold an RGB triple, which is not a colour on its own. */
function palette(hue: string): string {
  return `rgb(var(--palette-${hue}))`;
}

function trailColour(index: number): string {
  return palette(TRAIL_HUES[index % TRAIL_COLOURS] ?? 'emerald');
}

/** Keeps the touch area out of the notch, the home bar and the corners the browser keeps for itself. */
const FULL_FRAME_STYLE = {
  paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
  paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
  paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
  paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
} as const;
const AREA_STYLE = {
  marginLeft: 'env(safe-area-inset-left)',
  marginRight: 'env(safe-area-inset-right)',
  marginBottom: 'env(safe-area-inset-bottom)',
} as const;

type InputKind = 'touch' | 'pen' | 'mouse';

const INPUT_KEYS: Record<InputKind, string> = {
  touch: 'touch.input.touch',
  pen: 'touch.input.pen',
  mouse: 'touch.input.mouse',
};

/** A position as a fraction (0..1) of the touch area's width and height, so it stays put when the area resizes. */
interface Point {
  x: number;
  y: number;
}

interface Trail {
  /** Unique per finger press, since the browser reuses pointer ids. */
  key: number;
  colour: number;
  points: Point[];
  /** Contact size in CSS pixels; null where the browser gives none (it reports 1 × 1). */
  size: { width: number; height: number } | null;
}

interface PenState {
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  /** `buttons` bits: 2 is the barrel button, 32 the eraser. */
  button: 'none' | 'barrel' | 'eraser';
}

function sizeOf(event: { width: number; height: number }): Trail['size'] {
  const { width, height } = event;
  if (!(width > 0 && height > 0) || (width === 1 && height === 1)) return null;
  return { width, height };
}

function penOf(event: PointerEvent<HTMLDivElement>): PenState {
  let button: PenState['button'] = 'none';
  if (event.buttons & 32) button = 'eraser';
  else if (event.buttons & 2) button = 'barrel';
  return { pressure: event.pressure, tiltX: event.tiltX, tiltY: event.tiltY, twist: event.twist, button };
}

interface Readout {
  label: string;
  value: ReactNode;
  /** Numbers and units read left to right in every language. */
  numeric?: boolean;
}

function kindOf(pointerType: string): InputKind {
  return pointerType === 'pen' || pointerType === 'mouse' ? pointerType : 'touch';
}

function ReadoutRow({ label, value, numeric }: Readout) {
  return (
    <Item size="sm" role="listitem" data-readout>
      <ItemTitle>
        <Text size="sm" tone="muted">
          {label}
        </Text>
      </ItemTitle>
      <ItemEnd>
        <Text size="sm" weight="semibold" numeric>
          <bdi data-testid="value" dir={numeric ? 'ltr' : undefined}>
            {value}
          </bdi>
        </Text>
      </ItemEnd>
    </Item>
  );
}

/** A drawing area: each finger draws its own trail, the readout counts fingers down, and grid mode lights touched cells. */
export function TouchPage() {
  const gridId = useId();
  const [active, setActive] = useState<ReadonlyMap<number, Trail>>(new Map());
  const [done, setDone] = useState<readonly Trail[]>([]);
  const [most, setMost] = useState(0);
  const [kind, setKind] = useState<InputKind | null>(null);
  const [pen, setPen] = useState<PenState | null>(null);
  const [grid, setGrid] = useState(false);
  const [cells, setCells] = useState<ReadonlySet<number>>(new Set());
  // Pointer events can arrive several per frame, before a render; handlers read and change these directly.
  const live = useRef(new Map<number, Trail>());
  const presses = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement !== null && document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const show = () => setActive(new Map(live.current));

  // A finger lifted while the tab is hidden never sends its pointerup.
  usePageCleanup(() => {
    const lifted = [...live.current.values()];
    live.current.clear();
    show();
    if (lifted.length > 0) setDone((previous) => [...previous, ...lifted].slice(-MAX_DONE_TRAILS));
  });

  const support = supportOf('pointerEvents');
  if (support !== 'ok') return <NotSupportedPanel icon={definition.icon} what={w('touch.pointers')} reason={support} />;

  const pointOf = (event: PointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / (rect.width || 1), y: (event.clientY - rect.top) / (rect.height || 1) };
  };

  /** Every sampled point of one event: the browser's coalesced points where it has them, else the event's own. */
  const pointsOf = (event: PointerEvent<HTMLDivElement>): Point[] => {
    const rect = event.currentTarget.getBoundingClientRect();
    const sampled = event.nativeEvent.getCoalescedEvents?.() ?? [];
    if (sampled.length === 0) return [pointOf(event)];
    return sampled.map((sample) => ({
      x: (sample.clientX - rect.left) / (rect.width || 1),
      y: (sample.clientY - rect.top) / (rect.height || 1),
    }));
  };

  const record = (event: PointerEvent<HTMLDivElement>, points: Point[]) => {
    const reached = points.map((point) => {
      const column = Math.min(GRID_COLUMNS - 1, Math.max(0, Math.floor(point.x * GRID_COLUMNS)));
      const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(point.y * GRID_ROWS)));
      return row * GRID_COLUMNS + column;
    });
    if (grid) {
      setCells((previous) => (reached.every((cell) => previous.has(cell)) ? previous : new Set([...previous, ...reached])));
    }
    const pointerKind = kindOf(event.pointerType);
    setKind(pointerKind);
    setPen(pointerKind === 'pen' ? penOf(event) : null);
  };

  const handleDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = pointOf(event);
    const key = presses.current++;
    live.current.set(event.pointerId, { key, colour: key % TRAIL_COLOURS, points: [point], size: sizeOf(event) });
    const down = live.current.size;
    show();
    setMost((previous) => Math.max(previous, down));
    record(event, [point]);
  };

  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    const trail = live.current.get(event.pointerId);
    if (!trail) return;
    const points = pointsOf(event);
    const kept = [...trail.points, ...points].slice(-MAX_TRAIL_POINTS);
    live.current.set(event.pointerId, { ...trail, points: kept, size: sizeOf(event) ?? trail.size });
    show();
    record(event, points);
  };

  const handleUp = (event: PointerEvent<HTMLDivElement>) => {
    const trail = live.current.get(event.pointerId);
    if (!trail) return;
    live.current.delete(event.pointerId);
    show();
    setDone((previous) => [...previous, trail].slice(-MAX_DONE_TRAILS));
  };

  const clear = () => {
    live.current.clear();
    show();
    setDone([]);
    setMost(0);
    setKind(null);
    setPen(null);
    setCells(new Set());
  };

  const canFull = supportOf('fullscreen') === 'ok';
  const toggleFull = () => {
    if (full) void document.exitFullscreen?.().catch(() => undefined);
    else void frame.current?.requestFullscreen?.().catch(() => undefined);
  };

  const trails = [...done, ...active.values()];
  const maxFingers = navigator.maxTouchPoints ?? 0;
  const mostValue =
    maxFingers > 0 ? <NumberPhrase words={w} wordKey="touch.most-of" values={{ most, max: maxFingers }} /> : formatNumber(most);
  const contacts = [...active.values()]
    .flatMap((trail) => (trail.size ? [trail.size] : []))
    .map((size) => w('touch.size-value', { width: formatNumber(size.width), height: formatNumber(size.height) }));
  const degree = (value: number) => `${formatNumber(value)}°`;
  const fingerReadouts: Readout[] = [
    { label: w('touch.now'), value: formatNumber(active.size), numeric: true },
    { label: w('touch.most'), value: mostValue, numeric: true },
    { label: w('touch.input'), value: w(kind ? INPUT_KEYS[kind] : 'touch.input.none') },
    ...(contacts.length === 0 ? [] : [{ label: w('touch.contact'), value: contacts.join(', '), numeric: true }]),
    ...(grid ? [{ label: w('touch.cells'), value: formatNumber(cells.size), numeric: true }] : []),
  ];
  const penReadouts: Readout[] =
    pen === null
      ? []
      : [
          { label: w('touch.pressure'), value: formatPercent(pen.pressure), numeric: true },
          { label: w('touch.tilt'), value: w('touch.tilt-value', { x: degree(pen.tiltX), y: degree(pen.tiltY) }), numeric: true },
          { label: w('touch.twist'), value: degree(pen.twist), numeric: true },
          { label: w('touch.pen-button'), value: w(`touch.pen-button.${pen.button}`) },
        ];

  return (
    <Stack gap="md">
      {/* Always a Card: swapping the element would remount the frame and drop full screen. */}
      <Card ref={frame} className={full ? 'flex flex-col gap-2 p-2' : 'contents'} style={full ? FULL_FRAME_STYLE : undefined}>
        {full && (
          <Button type="button" variant="outline" size="sm" icon={Minimize} onClick={toggleFull} className="self-end">
            {w('touch.exit-full-screen')}
          </Button>
        )}
        <Outline
          role="application"
          aria-label={w('touch.area')}
          dir="ltr"
          className={`relative ${full ? 'flex-1' : 'h-[45dvh] min-h-48 sm:h-[60dvh] sm:min-h-64'} touch-none select-none overflow-hidden`}
          style={full ? undefined : AREA_STYLE}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          onLostPointerCapture={handleUp}
          onContextMenu={(event) => event.preventDefault()}
        >
          <svg aria-hidden="true" className="absolute inset-0 size-full bg-surface-inset">
            {grid && (
              <g data-grid-lines className="stroke-text-muted" strokeOpacity={0.6} strokeWidth={1}>
                {Array.from({ length: GRID_COLUMNS - 1 }, (_, index) => {
                  const x = `${((index + 1) * 100) / GRID_COLUMNS}%`;
                  return <line key={`column-${x}`} x1={x} x2={x} y1="0" y2="100%" />;
                })}
                {Array.from({ length: GRID_ROWS - 1 }, (_, index) => {
                  const y = `${((index + 1) * 100) / GRID_ROWS}%`;
                  return <line key={`row-${y}`} x1="0" x2="100%" y1={y} y2={y} />;
                })}
              </g>
            )}
            {grid &&
              [...cells].map((cell) => (
                <rect
                  key={cell}
                  x={`${((cell % GRID_COLUMNS) * 100) / GRID_COLUMNS}%`}
                  y={`${(Math.floor(cell / GRID_COLUMNS) * 100) / GRID_ROWS}%`}
                  width={`${100 / GRID_COLUMNS}%`}
                  height={`${100 / GRID_ROWS}%`}
                  fill={palette(CELL_HUE)}
                  fillOpacity={0.4}
                />
              ))}
            {/* Unit-square coordinates stretched over the area, like the percent-sized grid cells. */}
            <svg aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none" className="overflow-visible">
              {trails.map((trail) => {
                if (trail.points.length === 1) return null;
                return (
                  <polyline
                    key={trail.key}
                    points={trail.points.map((point) => `${point.x},${point.y}`).join(' ')}
                    fill="none"
                    stroke={trailColour(trail.colour)}
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            {trails.map((trail) => {
              const [only] = trail.points;
              // A polyline of one point draws nothing, so a single tap gets a dot.
              if (trail.points.length !== 1 || !only) return null;
              return (
                <circle key={trail.key} data-tap cx={`${only.x * 100}%`} cy={`${only.y * 100}%`} r={4} fill={trailColour(trail.colour)} />
              );
            })}
            {[...active.values()].map((trail) => {
              const last = trail.points.at(-1);
              if (!last) return null;
              return (
                <circle
                  key={trail.key}
                  cx={`${last.x * 100}%`}
                  cy={`${last.y * 100}%`}
                  r={24}
                  fill="none"
                  stroke={trailColour(trail.colour)}
                  strokeWidth={2}
                />
              );
            })}
          </svg>
          {trails.length === 0 && (
            <div data-hint className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center">
              <Text tone="muted">{w('touch.area.hint')}</Text>
            </div>
          )}
        </Outline>
      </Card>
      <Card>
        <CardHeader
          actions={
            <>
              <Field orientation="horizontal" className="w-auto">
                <FieldLabel htmlFor={gridId}>{w('touch.grid')}</FieldLabel>
                <Switch id={gridId} checked={grid} onCheckedChange={setGrid} />
              </Field>
              <Button type="button" variant="outline" icon={Eraser} onClick={clear}>
                {w('touch.clear')}
              </Button>
              {canFull && (
                <Button type="button" variant="outline" icon={Maximize} onClick={toggleFull}>
                  {w('touch.full-screen')}
                </Button>
              )}
            </>
          }
        >
          <CardTitle>{w('touch.readings.title')}</CardTitle>
          <CardDescription>{w('touch.edges-note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ItemGroup divided>
            {fingerReadouts.map((readout) => (
              <ReadoutRow key={readout.label} label={readout.label} value={readout.value} numeric={readout.numeric} />
            ))}
          </ItemGroup>
          {penReadouts.length > 0 && (
            <>
              <Text weight="medium">{w('touch.pen-group')}</Text>
              <ItemGroup divided>
                {penReadouts.map((readout) => (
                  <ReadoutRow key={readout.label} label={readout.label} value={readout.value} numeric={readout.numeric} />
                ))}
              </ItemGroup>
            </>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
