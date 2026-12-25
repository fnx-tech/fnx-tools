import { Camera } from 'lucide-react';
import { lazy } from 'react';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { autoCheck } from './autoCheck';
import { cameraWords } from './words';

export const definition: TestDefinition = {
  id: 'camera',
  order: 9,
  icon: Camera,
  titleKey: 'camera.title',
  summaryKey: 'camera.summary',
  introKey: 'camera.intro',
  words: cameraWords,
  group: 'sound-camera',
  autoCheck,
  Page: lazy(() => import('./CameraPage').then((module) => ({ default: module.CameraPage }))),
};
