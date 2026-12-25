import { appWords } from '../app/language/appWords';
import { countryName, DEFAULT_COUNTRY } from '../speed/countries';
import type { ResultKey, RunStep, ServerPlace, SpeedResult, SpeedRun } from '../speed/runState';
import { formatMbps, formatMs, formatPercentFigure } from './formatSpeed';

export type FigureUnit = 'mbps' | 'ms' | 'percent';

export interface Figure {
  id: string;
  labelKey: string;
  unit: FigureUnit;
  /** Null: not measured or not reached. */
  value: number | null;
}

/** The word that wraps a formatted figure with its unit, as `{value} Mbps`. */
export const UNIT_PHRASE_KEYS: Record<FigureUnit, string> = {
  mbps: 'value.mbps',
  ms: 'value.ms',
  percent: 'value.percent',
};

/** The figures of one result, in this order: download, upload, delay, then jitter (nearby) or data sent again (abroad). */
export function figuresOf(kind: ResultKey, result: SpeedResult): Figure[] {
  const shared: Figure[] = [
    { id: 'download', labelKey: 'result.download', unit: 'mbps', value: result.downloadMbps },
    { id: 'upload', labelKey: 'result.upload', unit: 'mbps', value: result.uploadMbps },
    { id: 'delay', labelKey: 'result.delay', unit: 'ms', value: result.delayMs },
  ];
  if (kind === 'abroad') {
    return [...shared, { id: 'resent', labelKey: 'result.resent', unit: 'percent', value: result.resentPercent }];
  }
  return [...shared, { id: 'jitter', labelKey: 'result.jitter', unit: 'ms', value: result.jitterMs }];
}

export function formatFigure(unit: FigureUnit, value: number): string {
  if (unit === 'mbps') return formatMbps(value);
  if (unit === 'ms') return formatMs(value);
  return formatPercentFigure(value);
}

/** The figure with its unit as one phrase in the page language. */
export function figureText(unit: FigureUnit, value: number): string {
  return appWords(UNIT_PHRASE_KEYS[unit], { value: formatFigure(unit, value) });
}

/** The country of a far test: the one the server reported, else the one chosen. */
export function abroadCountry(result: SpeedResult, chosenCountry: string): string {
  return result.place?.country ?? chosenCountry;
}

/** The result's name in the copied text: "Nearby", or "Abroad: Germany". */
export function resultTitle(kind: ResultKey, result: SpeedResult, chosenCountry: string, language: string): string {
  if (kind === 'nearby') return appWords('result.nearby-title');
  return appWords('result.abroad-title', { country: countryName(abroadCountry(result, chosenCountry), language) });
}

/** One server's result as the page lists it. */
export interface ResultRow {
  /** `nearby`, else the far server's chosen country code. */
  id: string;
  kind: ResultKey;
  /** The chosen country of a far test; null for nearby. */
  country: string | null;
  result: SpeedResult;
  /** True for a far test the visitor added after the default run. */
  extra: boolean;
}

/** Nearby, the default country, then each extra location in the order first run. */
export function resultRows(run: Pick<SpeedRun, 'nearby' | 'abroad' | 'extras'>): ResultRow[] {
  return [
    { id: 'nearby', kind: 'nearby', country: null, result: run.nearby, extra: false },
    { id: DEFAULT_COUNTRY, kind: 'abroad', country: DEFAULT_COUNTRY, result: run.abroad, extra: false },
    ...run.extras.map((entry) => ({
      id: entry.country,
      kind: 'abroad' as const,
      country: entry.country,
      result: entry.result,
      extra: true,
    })),
  ];
}

/** A row's name on the page: "Nearby", or the far server's country in the page language. */
export function rowTitle(row: ResultRow, language: string): string {
  if (row.country === null) return appWords('result.nearby-title');
  return countryName(abroadCountry(row.result, row.country), language);
}

export type LiveFigureId = 'download' | 'upload' | 'delay';

/** What a step measures: on which server, and which figure; finding a server measures none. */
const STEP_TARGETS: Record<RunStep, { far: boolean; figure: LiveFigureId | null }> = {
  'nearby-download': { far: false, figure: 'download' },
  'nearby-upload': { far: false, figure: 'upload' },
  'nearby-delay': { far: false, figure: 'delay' },
  'abroad-locate': { far: true, figure: null },
  'abroad-download': { far: true, figure: 'download' },
  'abroad-upload': { far: true, figure: 'upload' },
};

export interface LiveTarget {
  /** The `ResultRow.id` of the server being measured. */
  rowId: string;
  figure: LiveFigureId | null;
}

/** The server and figure the step in progress measures; null between steps. */
export function liveTarget(run: Pick<SpeedRun, 'step' | 'extraCountry'>): LiveTarget | null {
  if (run.step === null) return null;
  const target = STEP_TARGETS[run.step];
  return { rowId: target.far ? (run.extraCountry ?? DEFAULT_COUNTRY) : 'nearby', figure: target.figure };
}

/** "City, Country" with whichever part the service reported; null when it reported none. */
export function placeText(place: ServerPlace | null, language: string): string | null {
  if (place === null) return null;
  const parts = [place.city, place.country === null ? null : countryName(place.country, language)].filter(
    (part): part is string => part !== null && part !== '',
  );
  return parts.length === 0 ? null : parts.join(', ');
}
