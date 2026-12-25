import { Speaker } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { speakersWords } from './words';

export const definition: TestDefinition = {
  id: 'speakers',
  order: 7,
  icon: Speaker,
  titleKey: 'speakers.title',
  summaryKey: 'speakers.summary',
  introKey: 'speakers.intro',
  words: speakersWords,
  group: 'sound-camera',
  Page: lazy(() => import('./SpeakersPage').then((module) => ({ default: module.SpeakersPage }))),
};
