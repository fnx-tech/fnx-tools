import { useState } from 'react';
import { usePageCleanup } from '../../shared';
import { TonePlayer } from './tonePlayer';

/** One player for the page; leaving the page or hiding the tab stops the sound, closes the context and calls `onStopped`. */
export function useTonePlayer(onStopped: () => void): TonePlayer {
  const [player] = useState(() => new TonePlayer());
  usePageCleanup(() => {
    player.close();
    onStopped();
  });
  return player;
}
