import { Compass } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { sensorsWords } from './words';

export const definition: TestDefinition = {
  id: 'sensors',
  order: 11,
  icon: Compass,
  titleKey: 'sensors.title',
  summaryKey: 'sensors.summary',
  introKey: 'sensors.intro',
  words: sensorsWords,
  group: 'sensors-location',
  autoCheck,
  Page: lazy(() => import('./SensorsPage').then((module) => ({ default: module.SensorsPage }))),
};
