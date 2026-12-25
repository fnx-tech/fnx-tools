import { BatteryMedium } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { batteryWords } from './words';

export const definition: TestDefinition = {
  id: 'battery',
  order: 13,
  icon: BatteryMedium,
  titleKey: 'battery.title',
  summaryKey: 'battery.summary',
  introKey: 'battery.intro',
  words: batteryWords,
  group: 'device',
  autoCheck,
  Page: lazy(() => import('./BatteryPage').then((module) => ({ default: module.BatteryPage }))),
};
