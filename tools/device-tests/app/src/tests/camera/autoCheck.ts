import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { supportOf, unsupportedOutcome } from '../../shared';
import { constraintsOf, failureOf } from './cameraRequest';
import { cameraWords as w } from './words';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  const support = supportOf('mediaDevices');
  if (support !== 'ok') return unsupportedOutcome(support, w('camera.what-missing'));
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraintsOf({ deviceId: null, facing: null, resolution: 'default' }));
    const tracks = stream.getTracks();
    const live = tracks.some((track) => track.readyState === 'live');
    for (const track of tracks) track.stop();
    return { result: live ? 'works' : 'does-not-work' };
  } catch (error) {
    return { result: failureOf(error) === 'refused' ? 'permission-refused' : 'does-not-work' };
  }
}
