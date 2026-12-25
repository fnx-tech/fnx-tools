import { Vibrate } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { THREE_SHORT, vibrate } from './buzz';
import { vibrationWords } from './words';

export const definition: TestDefinition = {
  id: 'vibration',
  order: 12,
  icon: Vibrate,
  titleKey: 'vibration.title',
  summaryKey: 'vibration.summary',
  introKey: 'vibration.intro',
  words: vibrationWords,
  group: 'sensors-location',
  tryNow: { labelKey: 'vibration.try', run: () => vibrate(THREE_SHORT), stop: () => vibrate(0) },
  Page: lazy(() => import('./VibrationPage').then((module) => ({ default: module.VibrationPage }))),
};
