import type { WordLookup } from '../app/language/folderWords';
import { formatNumber } from './formatNumber';

export interface NumberPhraseProps {
  words: WordLookup;
  wordKey: string;
  /** A number is shown whole through `formatNumber`; a string is shown as given, already formatted. */
  values: Readonly<Record<string, number | string>>;
  /** Words put into the phrase that keep the reader's direction, such as a side's name. */
  plain?: Readonly<Record<string, string>>;
}

const MARK = '\u0000';

/** A phrase in the reader's language with only its numbers kept left to right, in the order the phrase puts them. */
export function NumberPhrase({ words, wordKey, values, plain = {} }: NumberPhraseProps) {
  const names = Object.keys(values);
  const marked = words(wordKey, {
    ...plain,
    ...Object.fromEntries(names.map((name, index) => [name, `${MARK}${index}${MARK}`])),
  });
  const seen = new Map<string, number>();
  // Odd pieces sit between two marks and hold the index of a value.
  const parts = marked.split(MARK).map((piece, place) => {
    if (place % 2 === 0) return piece;
    const name = names[Number(piece)] ?? '';
    const value = values[name] ?? '';
    const times = (seen.get(name) ?? 0) + 1;
    seen.set(name, times);
    return (
      <bdi key={`${name}:${times}`} dir="ltr">
        {typeof value === 'number' ? formatNumber(value) : value}
      </bdi>
    );
  });
  return <>{parts}</>;
}
