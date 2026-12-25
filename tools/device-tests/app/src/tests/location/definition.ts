import { MapPin } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { locationWords } from './words';

export const definition: TestDefinition = {
  id: 'location',
  order: 10,
  icon: MapPin,
  titleKey: 'location.title',
  summaryKey: 'location.summary',
  introKey: 'location.intro',
  words: locationWords,
  group: 'sensors-location',
  autoCheck,
  Page: lazy(() => import('./LocationPage').then((module) => ({ default: module.LocationPage }))),
};
