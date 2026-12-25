import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { supportOf, unsupportedOutcome } from '../../shared';
import { hasValue, NO_READINGS_MS, needsTapPermission } from './motionEvents';
import { sensorsWords as w } from './words';

export function autoCheck(): Promise<AutoCheckOutcome> {
  const orientation = supportOf('deviceOrientation');
  const motion = supportOf('deviceMotion');
  if (orientation !== 'ok' && motion !== 'ok') {
    return Promise.resolve(unsupportedOutcome(orientation === 'needs-https' ? 'needs-https' : motion, w('sensors.what')));
  }
  if (needsTapPermission()) return Promise.resolve({ result: 'needs-you' });
  return new Promise((resolve) => {
    const finish = (outcome: AutoCheckOutcome) => {
      window.clearTimeout(timer);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
      resolve(outcome);
    };
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (hasValue(event.alpha, event.beta, event.gamma)) finish({ result: 'works' });
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const { acceleration: a, accelerationIncludingGravity: g, rotationRate: r } = event;
      if (hasValue(a?.x, a?.y, a?.z, g?.x, g?.y, g?.z, r?.alpha, r?.beta, r?.gamma)) finish({ result: 'works' });
    };
    const timer = window.setTimeout(() => finish({ result: 'not-supported' }), NO_READINGS_MS);
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
  });
}
