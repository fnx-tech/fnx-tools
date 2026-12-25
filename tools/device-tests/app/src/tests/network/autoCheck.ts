import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { networkWords as w } from './words';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  return navigator.onLine ? { result: 'works', reading: w('network.online') } : { result: 'does-not-work', reading: w('network.offline') };
}
