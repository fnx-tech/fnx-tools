import { Kbd, KbdGroup } from '@fenix/ui';
import { Fragment } from 'react';
import type { WordLookup } from '../../app/language/folderWords';

export interface KeyPhraseProps {
  words: WordLookup;
  wordKey: string;
  /** Each `{name}` in the phrase and the keys it shows: one key, or the keys of a shortcut pressed together. */
  keys: Readonly<Record<string, readonly string[]>>;
}

const MARK = '\u0000';

/** A phrase in the reader's language with its key names drawn as key caps; a shortcut keeps its keys left to right. */
export function KeyPhrase({ words, wordKey, keys }: KeyPhraseProps) {
  const names = Object.keys(keys);
  const marked = words(wordKey, Object.fromEntries(names.map((name, index) => [name, `${MARK}${index}${MARK}`])));
  // Odd pieces sit between two marks and hold the index of a key name.
  return (
    <>
      {marked.split(MARK).map((piece, place) => {
        if (place % 2 === 0) return piece;
        const name = names[Number(piece)] ?? '';
        const caps = keys[name] ?? [];
        if (caps.length === 1) return <Kbd key={name}>{caps[0]}</Kbd>;
        return (
          <KbdGroup key={name} dir="ltr">
            {caps.map((cap, index) => (
              <Fragment key={cap}>
                {index > 0 ? '+' : null}
                <Kbd>{cap}</Kbd>
              </Fragment>
            ))}
          </KbdGroup>
        );
      })}
    </>
  );
}
