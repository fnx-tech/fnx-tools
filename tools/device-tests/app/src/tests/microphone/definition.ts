import { Mic } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { microphoneWords } from './words';

export const definition: TestDefinition = {
  id: 'microphone',
  order: 6,
  icon: Mic,
  titleKey: 'microphone.title',
  summaryKey: 'microphone.summary',
  introKey: 'microphone.intro',
  words: microphoneWords,
  group: 'sound-camera',
  autoCheck,
  Page: lazy(() => import('./MicrophonePage').then((module) => ({ default: module.MicrophonePage }))),
};
