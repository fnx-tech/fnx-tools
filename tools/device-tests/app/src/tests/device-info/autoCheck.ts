import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { readBrowserFacts } from './browserFacts';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  const { browser, system } = await readBrowserFacts();
  const reading = [browser, system].filter(Boolean).join(' · ');
  return reading === '' ? { result: 'seen' } : { result: 'seen', reading };
}
