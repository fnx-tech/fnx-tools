import { Keyboard } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { keyboardWords } from './words';

export const definition: TestDefinition = {
  id: 'keyboard',
  order: 4,
  icon: Keyboard,
  titleKey: 'keyboard.title',
  summaryKey: 'keyboard.summary',
  introKey: 'keyboard.intro',
  words: keyboardWords,
  width: 'wide',
  group: 'input',
  Page: lazy(() => import('./KeyboardPage').then(({ KeyboardPage }) => ({ default: KeyboardPage }))),
};
