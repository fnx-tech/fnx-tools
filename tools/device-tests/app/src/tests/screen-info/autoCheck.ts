import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { formatNumber } from '../../shared';
import { readFacts } from './useScreenFacts';
import { screenInfoWords as w } from './words';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  const { screenSize } = readFacts();
  return {
    result: 'seen',
    reading: w('screen-info.size-value', { width: formatNumber(screenSize.width), height: formatNumber(screenSize.height) }),
  };
}
