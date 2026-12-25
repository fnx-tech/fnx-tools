import { appWords } from '../app/language/appWords';
import type { SpeedResult } from '../speed/runState';
import { type LiveFigureId, type LiveTarget, placeText, type ResultRow } from './resultFigures';

const STEP_KEYS: Record<LiveFigureId, string> = {
  download: 'step.download',
  upload: 'step.upload',
  delay: 'step.delay',
};

/** The step in words, naming its server: "Germany: download". */
export function stepText(target: LiveTarget | null, server: string): string {
  if (target === null) return appWords('step.working');
  return appWords(target.figure === null ? 'step.locate' : STEP_KEYS[target.figure], { server });
}

export function figureValue(result: SpeedResult, figure: LiveFigureId): number | null {
  if (figure === 'download') return result.downloadMbps;
  if (figure === 'upload') return result.uploadMbps;
  return result.delayMs;
}

/** Where the row's server is, under its name: city and country nearby; the city alone abroad, as the name is the country. */
export function rowPlace(row: ResultRow, language: string): string | null {
  return row.kind === 'nearby' ? placeText(row.result.place, language) : row.result.place?.city || null;
}
