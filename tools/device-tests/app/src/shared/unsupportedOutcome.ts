import { appWords } from '../app/language/appWords';
import type { AutoCheckOutcome } from '../app/registry/testDefinition';
import type { Support } from './supportOf';

/** The automatic check's answer when `supportOf` is not `ok`; on plain http the reading says why. */
export function unsupportedOutcome(support: Exclude<Support, 'ok'>, what: string): AutoCheckOutcome {
  if (support === 'needs-https') return { result: 'not-supported', reading: appWords('shared.not-supported.needs-https', { what }) };
  return { result: 'not-supported' };
}
