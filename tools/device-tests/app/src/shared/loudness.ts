/** A sample this close to full scale counts as clipped: the microphone or its amplifier ran out of room. */
export const CLIP_LEVEL = 0.99;

/** The quietest sound drawn above the floor, in decibels below full scale; quieter is drawn as silence. */
const FLOOR_DB = 60;

/** The largest absolute sample in `samples`, from 0 (silence) to 1 (full scale). */
export function peakOf(samples: Float32Array): number {
  let loudest = 0;
  for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample));
  return Math.min(1, loudest);
}

/**
 * A peak from 0 to 1 on the scale an ear hears, for drawing: 0 at 60 dB below full scale or quieter, 1 at full scale.
 * Quiet speech peaks near 0.05 of full scale, which a straight scale would draw almost flat.
 */
export function loudness(peak: number): number {
  if (peak <= 0) return 0;
  const db = 20 * Math.log10(peak);
  return Math.min(1, Math.max(0, (db + FLOOR_DB) / FLOOR_DB));
}
