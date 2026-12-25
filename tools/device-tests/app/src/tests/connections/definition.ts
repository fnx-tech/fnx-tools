import { Bluetooth } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { connectionsWords } from './words';

export const definition: TestDefinition = {
  id: 'connections',
  order: 16,
  icon: Bluetooth,
  titleKey: 'connections.title',
  summaryKey: 'connections.summary',
  introKey: 'connections.intro',
  words: connectionsWords,
  group: 'device',
  Page: lazy(() => import('./ConnectionsPage').then((module) => ({ default: module.ConnectionsPage }))),
};
