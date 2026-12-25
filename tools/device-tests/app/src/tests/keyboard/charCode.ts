import { LAYOUTS } from './layouts';
import type { LayoutMap } from './useLayoutMap';

const NAMED_KEYS: Readonly<Record<string, string>> = {
  ' ': 'Space',
  Enter: 'Enter',
  Backspace: 'Backspace',
  // What an on-screen keyboard's delete and return keys are sent as.
  '\b': 'Backspace',
  '\n': 'Enter',
};

// Each shifted symbol with the key that carries it on a US layout.
const SHIFTED: Readonly<Record<string, string>> = {
  '!': 'Digit1',
  '@': 'Digit2',
  '#': 'Digit3',
  $: 'Digit4',
  '%': 'Digit5',
  '^': 'Digit6',
  '&': 'Digit7',
  '*': 'Digit8',
  '(': 'Digit9',
  ')': 'Digit0',
  _: 'Minus',
  '+': 'Equal',
  '{': 'BracketLeft',
  '}': 'BracketRight',
  '|': 'Backslash',
  ':': 'Semicolon',
  '"': 'Quote',
  '<': 'Comma',
  '>': 'Period',
  '?': 'Slash',
  '~': 'Backquote',
};

// English caps of the full-size drawing: the fallback where the browser gives no layout map.
const ENGLISH = new Map<string, string>();
for (const spot of LAYOUTS.full.keys) {
  if (spot.label.kind === 'char') ENGLISH.set(spot.label.en.toLowerCase(), spot.code);
}

/** The key code of the key that types `character`, by the visitor's own layout where known, else the English caps; `null` where no key matches. */
export function codeOfCharacter(character: string, characters: LayoutMap): string | null {
  const named = NAMED_KEYS[character];
  if (named !== undefined) return named;
  const lower = character.toLowerCase();
  for (const [code, typed] of characters) {
    if (typed.toLowerCase() === lower) return code;
  }
  return ENGLISH.get(lower) ?? SHIFTED[character] ?? null;
}
