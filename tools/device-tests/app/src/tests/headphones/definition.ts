import { Headphones } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { headphonesWords } from './words';

export const definition: TestDefinition = {
  id: 'headphones',
  order: 8,
  icon: Headphones,
  titleKey: 'headphones.title',
  summaryKey: 'headphones.summary',
  introKey: 'headphones.intro',
  words: headphonesWords,
  group: 'sound-camera',
  Page: lazy(() => import('./HeadphonesPage').then((module) => ({ default: module.HeadphonesPage }))),
};
