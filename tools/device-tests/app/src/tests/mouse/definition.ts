import { Mouse } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { mouseWords } from './words';

export const definition: TestDefinition = {
  id: 'mouse',
  order: 5,
  icon: Mouse,
  titleKey: 'mouse.title',
  summaryKey: 'mouse.summary',
  introKey: 'mouse.intro',
  words: mouseWords,
  group: 'input',
  Page: lazy(() => import('./MousePage').then((module) => ({ default: module.MousePage }))),
};
