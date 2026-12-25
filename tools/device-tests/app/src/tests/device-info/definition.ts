import { MonitorSmartphone } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { deviceInfoWords } from './words';

export const definition: TestDefinition = {
  id: 'device-info',
  order: 2,
  icon: MonitorSmartphone,
  titleKey: 'device-info.title',
  summaryKey: 'device-info.summary',
  introKey: 'device-info.intro',
  words: deviceInfoWords,
  group: 'device',
  autoCheck,
  Page: lazy(() => import('./DeviceInfoPage').then((module) => ({ default: module.DeviceInfoPage }))),
};
