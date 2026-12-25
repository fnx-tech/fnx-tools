import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import { formatPercent, supportOf, unsupportedOutcome } from '../../shared';
import { type BatteryReading, hasNoBattery } from './noBattery';
import { batteryWords as w } from './words';

export async function autoCheck(): Promise<AutoCheckOutcome> {
  const support = supportOf('battery');
  if (support !== 'ok') return unsupportedOutcome(support, w('battery.what'));
  try {
    const getBattery = (navigator as Navigator & { getBattery: () => Promise<BatteryReading> }).getBattery;
    const battery = await getBattery.call(navigator);
    if (hasNoBattery(battery)) return { result: 'seen', reading: formatPercent(battery.level) };
    return { result: 'works', reading: formatPercent(battery.level) };
  } catch {
    return { result: 'does-not-work' };
  }
}
