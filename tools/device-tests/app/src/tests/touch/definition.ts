import { Hand } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { touchWords } from './words';

export const definition: TestDefinition = {
  id: 'touch',
  order: 3,
  icon: Hand,
  titleKey: 'touch.title',
  summaryKey: 'touch.summary',
  introKey: 'touch.intro',
  words: touchWords,
  group: 'screen',
  Page: lazy(() => import('./TouchPage').then((module) => ({ default: module.TouchPage }))),
};
