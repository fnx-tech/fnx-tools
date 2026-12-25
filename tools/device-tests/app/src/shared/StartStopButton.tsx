import { Button } from '@fenix/ui';
import { appWords } from '../app/language/appWords';

export interface StartStopButtonProps {
  running: boolean;
  onStart: () => void;
  onStop: () => void;
  disabled?: boolean;
  /** Replace "Start" and "Stop" when the button runs only part of the page. */
  startLabel?: string;
  stopLabel?: string;
}

/** Reads "Start" while the test is idle and "Stop" while it runs, unless given its own labels. */
export function StartStopButton({ running, onStart, onStop, disabled = false, startLabel, stopLabel }: StartStopButtonProps) {
  return (
    <Button type="button" variant={running ? 'outline' : 'default'} disabled={disabled} onClick={running ? onStop : onStart}>
      {running ? (stopLabel ?? appWords('shared.stop')) : (startLabel ?? appWords('shared.start'))}
    </Button>
  );
}
