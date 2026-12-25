import type { SpeedResult } from '../speed/runState';

export type Grade = 'good' | 'fair' | 'poor';

export type Fit = 'fine' | 'struggle' | 'not-enough' | 'unknown';

export type UseKey = 'video-call' | 'hd-video' | 'ultra-video' | 'games';

/** What a line is judged on. `lossPercent` is data sent again, null when not measured; left out, games are judged on delay alone. */
export interface LineFigures {
  downloadMbps: number | null;
  uploadMbps: number | null;
  delayMs: number | null;
  lossPercent?: number | null;
}

/** Abroad download as a percent of nearby download; null when either is missing or nearby is zero. */
export function downloadShare(nearby: SpeedResult, abroad: SpeedResult): number | null {
  if (nearby.downloadMbps === null || abroad.downloadMbps === null || nearby.downloadMbps <= 0) return null;
  return (abroad.downloadMbps * 100) / nearby.downloadMbps;
}

/** 70% or more is good, 40% to under 70% fair, under 40% poor. */
export function gradeOf(sharePercent: number): Grade {
  if (sharePercent >= 70) return 'good';
  if (sharePercent >= 40) return 'fair';
  return 'poor';
}

/** How many ms more the abroad delay is than the nearby one, in whole ms; null when either is missing. */
export function delayGap(nearby: SpeedResult, abroad: SpeedResult): number | null {
  if (nearby.delayMs === null || abroad.delayMs === null) return null;
  return Math.round(abroad.delayMs) - Math.round(nearby.delayMs);
}

/** One limit on one figure: `min` is inclusive, `below` is exclusive. */
interface Limit {
  value: number | null;
  min?: number;
  below?: number;
}

type Met = 'yes' | 'no' | 'unknown';

function met(limits: readonly Limit[]): Met {
  let result: Met = 'yes';
  for (const { value, min, below } of limits) {
    if (value === null) {
      result = 'unknown';
      continue;
    }
    if ((min !== undefined && value < min) || (below !== undefined && value >= below)) return 'no';
  }
  return result;
}

/** A figure that is missing cannot fail a limit, but it stops the line being called fine or merely struggling. */
function fitOf(fine: readonly Limit[], struggle: readonly Limit[]): Fit {
  const forFine = met(fine);
  if (forFine === 'yes') return 'fine';
  const forStruggle = met(struggle);
  if (forStruggle === 'no') return 'not-enough';
  if (forFine === 'no' && forStruggle === 'yes') return 'struggle';
  return 'unknown';
}

/** Each use judged on the figures: video call, HD video, 4K video and online games. */
export function usesOf(line: LineFigures): Record<UseKey, Fit> {
  const { downloadMbps: down, uploadMbps: up, delayMs: delay, lossPercent: loss } = line;
  const lossLimits = (below: number): Limit[] => (loss === undefined ? [] : [{ value: loss, below }]);
  return {
    'video-call': fitOf(
      [
        { value: down, min: 3 },
        { value: up, min: 3 },
        { value: delay, below: 150 },
      ],
      [
        { value: down, min: 1.5 },
        { value: up, min: 1.5 },
        { value: delay, below: 300 },
      ],
    ),
    'hd-video': fitOf([{ value: down, min: 8 }], [{ value: down, min: 5 }]),
    'ultra-video': fitOf([{ value: down, min: 25 }], [{ value: down, min: 15 }]),
    games: fitOf([{ value: delay, below: 80 }, ...lossLimits(1)], [{ value: delay, below: 150 }, ...lossLimits(3)]),
  };
}
