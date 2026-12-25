import { appWords } from '../app/language/appWords';
import type { ResultKey, SpeedResult, SpeedRun } from '../speed/runState';
import { figuresOf, figureText, placeText, resultRows, resultTitle } from './resultFigures';

function resultLines(kind: ResultKey, result: SpeedResult, chosenCountry: string, language: string): string[] {
  const lines = ['', resultTitle(kind, result, chosenCountry, language)];
  if (result.state === 'skipped') return [...lines, appWords('state.skipped')];
  const place = placeText(result.place, language);
  if (place !== null) lines.push(place);
  for (const figure of figuresOf(kind, result)) {
    const value = figure.value === null ? appWords('value.not-measured') : figureText(figure.unit, figure.value);
    lines.push(`${appWords(figure.labelKey)}: ${value}`);
  }
  return lines;
}

/** The text "Copy result" puts on the clipboard: the title and date, then each result's place and figures, extra locations last. */
export function resultText(run: Pick<SpeedRun, 'nearby' | 'abroad' | 'extras'>, language: string, date: Date): string {
  return [
    `${appWords('app.title')} - ${date.toISOString().slice(0, 10)}`,
    ...resultRows(run).flatMap((row) => resultLines(row.kind, row.result, row.country ?? '', language)),
  ].join('\n');
}
