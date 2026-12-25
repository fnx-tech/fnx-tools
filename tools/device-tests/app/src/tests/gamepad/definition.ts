import { Gamepad2 } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { gamepadWords } from './words';

export const definition: TestDefinition = {
  id: 'gamepad',
  order: 14,
  icon: Gamepad2,
  titleKey: 'gamepad.title',
  summaryKey: 'gamepad.summary',
  introKey: 'gamepad.intro',
  words: gamepadWords,
  group: 'input',
  Page: lazy(() => import('./GamepadPage').then((module) => ({ default: module.GamepadPage }))),
};
