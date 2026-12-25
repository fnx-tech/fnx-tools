import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { supportOf, unsupportedOutcome } from '../../shared';
import { failureOf } from '../camera/cameraRequest';
import { microphoneWords as w } from './words';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  const media = supportOf('mediaDevices');
  const support = media === 'ok' ? supportOf('audioContext') : media;
  if (support !== 'ok') return unsupportedOutcome(support, w('microphone.what-missing'));
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tracks = stream.getTracks();
    const live = tracks.some((track) => track.readyState === 'live');
    for (const track of tracks) track.stop();
    return { result: live ? 'works' : 'does-not-work' };
  } catch (error) {
    return { result: failureOf(error) === 'refused' ? 'permission-refused' : 'does-not-work' };
  }
}
