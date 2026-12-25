import { supportOf } from '../../shared';

/** Three buzzes, on 100 ms off between them. */
export const THREE_SHORT = [200, 100, 200, 100, 200];

/** False when the browser refused: no press on the page yet, a frame without permission, or the system switched it off. */
export function vibrate(pattern: number | number[]): boolean {
  return supportOf('vibrate') === 'ok' && navigator.vibrate(pattern);
}
