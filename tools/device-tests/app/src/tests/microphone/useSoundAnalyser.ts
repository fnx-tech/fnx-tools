import { useEffect, useState } from 'react';

/** An analyser listening to `stream`, shared by the wave, the level meter and the recorder; its audio context closes when the stream goes. */
export function useSoundAnalyser(stream: MediaStream): AnalyserNode | null {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  useEffect(() => {
    const context = new AudioContext();
    // Safari starts a context made outside a tap suspended, which would keep every reading at 0; a call can fail or be undone
    // by a phone call or the lock screen, so every later change of state and the next tap try again.
    const wake = () => {
      if (context.state !== 'running') context.resume().catch(() => {});
    };
    wake();
    context.addEventListener('statechange', wake);
    document.addEventListener('pointerdown', wake);
    const source = context.createMediaStreamSource(stream);
    const node = context.createAnalyser();
    node.fftSize = 2048;
    source.connect(node);
    setAnalyser(node);
    return () => {
      context.removeEventListener('statechange', wake);
      document.removeEventListener('pointerdown', wake);
      setAnalyser(null);
      source.disconnect();
      node.disconnect();
      context.close().catch(() => {});
    };
  }, [stream]);

  return analyser;
}
