import { useStillMotion } from '@fenix/ui';
import { useEffect, useRef } from 'react';
import { CLIP_LEVEL, loudness, peakOf } from './loudness';

export interface SoundWaveProps {
  /** The sound to draw; nothing moves while it is null. */
  analyser: AnalyserNode | null;
  /** What the drawing shows, read by screen readers in its place. */
  label: string;
}

/** One bar holds the loudest moment of this many milliseconds, so the wave moves at 20 bars a second. */
const STEP_MS = 50;
/** A bar's width and the gap after it, in CSS pixels. */
const BAR_WIDTH = 3;
const BAR_GAP = 2;
/** Silence still draws a short bar, so the wave reads as one line. */
const MIN_BAR = 2;

interface Bar {
  level: number;
  clipped: boolean;
}

/** A brand colour as the canvas takes it; the brand files hold each colour as three numbers ("153 34 17"). */
function colourOf(style: CSSStyleDeclaration, name: string, alpha = 1): string {
  const value = style.getPropertyValue(name).trim();
  return value === '' ? style.color : `rgb(${value} / ${alpha})`;
}

/**
 * A sound recorder's scrolling wave of `analyser`: the newest sound enters at the end edge (the right in English, the left
 * in Arabic) and older sound moves toward the start; clipped moments are drawn in the error colour. It draws only while the
 * tab is visible. Under reduced motion it draws nothing, so the page keeps a still level meter beside it.
 */
export function SoundWave({ analyser, label }: SoundWaveProps) {
  const still = useStillMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (still || !canvas || !context || !analyser) return;
    const samples = new Float32Array(analyser.fftSize);
    const bars: Bar[] = [];
    let current: Bar = { level: 0, clipped: false };
    let bucketStart = performance.now();
    let frame = 0;

    const paint = (now: number) => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const style = getComputedStyle(canvas);
      const rtl = style.direction === 'rtl';
      const pitch = (BAR_WIDTH + BAR_GAP) * ratio;
      const barWidth = BAR_WIDTH * ratio;
      // Bars past the start edge are dropped; two spare cover the one sliding out.
      const room = Math.ceil(width / pitch) + 2;
      if (bars.length > room) bars.splice(0, bars.length - room);

      context.clearRect(0, 0, width, height);
      context.fillStyle = colourOf(style, '--border');
      context.fillRect(0, Math.floor(height / 2), width, Math.max(1, Math.round(ratio)));

      const wave = colourOf(style, '--primary-text');
      const clip = colourOf(style, '--error');
      // Every bar slides one pitch per step; `shift` is how far into the step the newest bar has gone.
      const shift = Math.min(1, (now - bucketStart) / STEP_MS) * pitch;
      // Age 0 is the bar still filling, at the end edge; age 1 the last one pushed, and so on toward the start.
      for (let age = 0; age <= bars.length; age += 1) {
        const bar = age === 0 ? current : bars[bars.length - age];
        const fromEnd = age * pitch + shift;
        if (bar === undefined || fromEnd > width) break;
        const x = rtl ? fromEnd : width - fromEnd - barWidth;
        const barHeight = Math.max(MIN_BAR * ratio, loudness(bar.level) * height * 0.92);
        context.fillStyle = bar.clipped ? clip : wave;
        context.fillRect(x, (height - barHeight) / 2, barWidth, barHeight);
      }
    };

    const tick = (now: number) => {
      analyser.getFloatTimeDomainData(samples);
      const peak = peakOf(samples);
      current = { level: Math.max(current.level, peak), clipped: current.clipped || peak >= CLIP_LEVEL };
      if (now - bucketStart >= STEP_MS) {
        bars.push(current);
        current = { level: 0, clipped: false };
        bucketStart = now;
      }
      paint(now);
      frame = requestAnimationFrame(tick);
    };

    const run = () => {
      bucketStart = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const handleVisibility = () => {
      cancelAnimationFrame(frame);
      if (document.visibilityState === 'visible') run();
    };

    run();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [analyser, still]);

  if (still) return null;
  return <canvas ref={canvasRef} role="img" aria-label={label} className="block h-28 w-full" />;
}
