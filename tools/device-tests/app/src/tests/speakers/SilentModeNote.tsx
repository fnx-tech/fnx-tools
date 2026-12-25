import { Alert, AlertDescription, isIpad } from '@fenix/ui';
import { speakersWords } from './words';

function isIphoneOrIpad(): boolean {
  return /iPhone|iPod/.test(navigator.userAgent) || isIpad();
}

/** Shown on iPhone and iPad only: with the silent switch on, Web Audio plays nothing and the speaker looks broken. */
export function SilentModeNote() {
  if (!isIphoneOrIpad()) return null;
  return (
    <Alert tone="info">
      <AlertDescription>{speakersWords('speakers.silent.note')}</AlertDescription>
    </Alert>
  );
}
