import { Wifi } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { networkWords } from './words';

export const definition: TestDefinition = {
  id: 'network',
  order: 17,
  icon: Wifi,
  titleKey: 'network.title',
  summaryKey: 'network.summary',
  introKey: 'network.intro',
  words: networkWords,
  group: 'device',
  autoCheck,
  Page: lazy(() => import('./NetworkPage').then((module) => ({ default: module.NetworkPage }))),
};
