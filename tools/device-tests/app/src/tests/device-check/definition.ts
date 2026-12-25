import { ListChecks } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { deviceCheckWords } from './words';

export const definition: TestDefinition = {
  id: 'device-check',
  order: 0,
  icon: ListChecks,
  titleKey: 'device-check.title',
  summaryKey: 'device-check.summary',
  introKey: 'device-check.intro',
  words: deviceCheckWords,
  Page: lazy(() => import('./DeviceCheckPage').then((module) => ({ default: module.DeviceCheckPage }))),
};
