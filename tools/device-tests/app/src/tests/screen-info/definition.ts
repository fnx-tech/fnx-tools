import { Monitor } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { screenInfoWords } from './words';

export const definition: TestDefinition = {
  id: 'screen-info',
  order: 1,
  icon: Monitor,
  titleKey: 'screen-info.title',
  summaryKey: 'screen-info.summary',
  introKey: 'screen-info.intro',
  words: screenInfoWords,
  group: 'screen',
  autoCheck,
  Page: lazy(() => import('./ScreenInfoPage').then((module) => ({ default: module.ScreenInfoPage }))),
};
