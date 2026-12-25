import { Zap } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { stuckPixelWords } from './words';

export const definition: TestDefinition = {
  id: 'stuck-pixel',
  order: 15,
  icon: Zap,
  titleKey: 'stuck-pixel.title',
  summaryKey: 'stuck-pixel.summary',
  introKey: 'stuck-pixel.intro',
  words: stuckPixelWords,
  group: 'screen',
  Page: lazy(() => import('./StuckPixelPage').then((module) => ({ default: module.StuckPixelPage }))),
};
