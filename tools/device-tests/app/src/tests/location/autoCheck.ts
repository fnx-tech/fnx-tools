import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { formatNumber, supportOf, unsupportedOutcome } from '../../shared';
import { failureOf, OPTIONS } from './positionRequest';
import { locationWords as w } from './words';

export function autoCheck(): Promise<AutoCheckOutcome> {
  const support = supportOf('geolocation');
  if (support !== 'ok') return Promise.resolve(unsupportedOutcome(support, w('location.what-missing')));
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ result: 'works', reading: w('location.metres', { value: formatNumber(position.coords.accuracy) }) }),
      (error) => resolve({ result: failureOf(error) === 'refused' ? 'permission-refused' : 'does-not-work' }),
      OPTIONS,
    );
  });
}
