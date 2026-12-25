/** On a laptop, no event within this time means there is no motion sensor. */
export const NO_READINGS_MS = 2000;

/** Desktop Chrome fires one event with every value null when there is no sensor; that is not a reading. */
export function hasValue(...values: (number | null | undefined)[]): boolean {
  return values.some((value) => value !== null && value !== undefined);
}

type PermissionCall = { requestPermission?: () => Promise<PermissionState | 'granted' | 'denied'> };

const EVENT_APIS = ['DeviceMotionEvent', 'DeviceOrientationEvent'] as const;

function apiOf(name: (typeof EVENT_APIS)[number]): PermissionCall | undefined {
  // `requestPermission` exists only in Safari, so the DOM types do not declare it.
  return (window as unknown as Record<string, PermissionCall | undefined>)[name];
}

/** iPhone, and iPad that reports itself as a Mac. Desktop Chromium can also expose `requestPermission` and answer "denied" without asking anyone. */
function isAppleTouchDevice(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** True where motion may be read only after `askPermission` from a tap (iPhone). */
export function needsTapPermission(): boolean {
  return isAppleTouchDevice() && EVENT_APIS.some((name) => typeof apiOf(name)?.requestPermission === 'function');
}

/** iPhone only lets a page read motion after `requestPermission`, called from a tap; elsewhere it is absent. Both requests start before the first await, so Safari sees them inside the tap. */
export async function askPermission(): Promise<boolean> {
  if (!needsTapPermission()) return true;
  const asks: Promise<boolean>[] = [];
  for (const name of EVENT_APIS) {
    const api = apiOf(name);
    if (typeof api?.requestPermission !== 'function') continue;
    try {
      asks.push(api.requestPermission().then((answer) => answer === 'granted'));
    } catch {
      asks.push(Promise.resolve(false));
    }
  }
  const answers = await Promise.all(asks.map((ask) => ask.catch(() => false)));
  return answers.every(Boolean);
}

/** The eight points of the compass, in clockwise order from north. */
export const COMPASS_POINTS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

/** The compass point a heading in degrees falls in. */
export function compassPoint(heading: number): (typeof COMPASS_POINTS)[number] {
  return COMPASS_POINTS[Math.round((((heading % 360) + 360) % 360) / 45) % 8] ?? 'n';
}

/** Degrees clockwise from north: iPhone's `webkitCompassHeading`, or Android's absolute `alpha` (counter-clockwise); null when the event has neither. */
export function headingOf(event: Event & { alpha?: number | null; absolute?: boolean; webkitCompassHeading?: number }): number | null {
  if (typeof event.webkitCompassHeading === 'number' && Number.isFinite(event.webkitCompassHeading)) return event.webkitCompassHeading;
  if (event.type === 'deviceorientationabsolute' && typeof event.alpha === 'number') return (360 - event.alpha) % 360;
  return null;
}
