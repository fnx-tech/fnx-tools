/** What a key cap shows: the layout's character (English when the browser does not say), the Meta legend of the platform, or fixed text such as `F5`, English in every language as on the keyboards sold in Iraq. */
export type CapLabel = { kind: 'char'; en: string } | { kind: 'meta' } | { kind: 'text'; text: string };

/** One key, in quarter key widths across and half key heights down, so every standard key size lands on the grid. */
export interface KeySpot {
  code: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: CapLabel;
  /** A second piece of a key drawn in two parts (the ISO Enter); it lights with its key but carries no label. */
  part?: true;
}

export interface KeyboardLayout {
  keys: readonly KeySpot[];
  columns: number;
  rows: number;
}

export type LayoutId = 'full' | 'laptop' | 'iso';

export const LAYOUT_IDS: readonly LayoutId[] = ['full', 'laptop', 'iso'];

type KeyItem = readonly [code: string, width: number, label: CapLabel] | number;

const char = (en: string): CapLabel => ({ kind: 'char', en });
const META: CapLabel = { kind: 'meta' };
const text = (value: string): CapLabel => ({ kind: 'text', text: value });

/** Lays keys left to right from `start` (in key widths) on row `y`; a bare number is a gap of that many key widths. */
function row(y: number, start: number, items: readonly KeyItem[], height = 2): KeySpot[] {
  let x = start * 4;
  const keys: KeySpot[] = [];
  for (const item of items) {
    if (typeof item === 'number') {
      x += item * 4;
      continue;
    }
    const [code, width, label] = item;
    keys.push({ code, x, y, w: width * 4, h: height, label });
    x += width * 4;
  }
  return keys;
}

const letters = (codes: string): KeyItem[] => [...codes].map((letter) => [`Key${letter}`, 1, char(letter)] as const);
const fKeys = (from: number): KeyItem[] => [0, 1, 2, 3].map((step) => [`F${from + step}`, 1, text(`F${from + step}`)] as const);

const NUMBER_ROW: KeyItem[] = [
  ['Backquote', 1, char('`')],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((digit) => [`Digit${digit}`, 1, char(String(digit))] as const),
  ['Minus', 1, char('-')],
  ['Equal', 1, char('=')],
  ['Backspace', 2, text('Backspace')],
];

const FUNCTION_ROW = row(0, 0, [['Escape', 1, text('Esc')], 1, ...fKeys(1), 0.5, ...fKeys(5), 0.5, ...fKeys(9)]);

const BOTTOM_ROW = row(11, 0, [
  ['ControlLeft', 1.25, text('Ctrl')],
  ['MetaLeft', 1.25, META],
  ['AltLeft', 1.25, text('Alt')],
  ['Space', 6.25, text('Space')],
  ['AltRight', 1.25, text('Alt')],
  ['MetaRight', 1.25, META],
  ['ContextMenu', 1.25, text('Menu')],
  ['ControlRight', 1.25, text('Ctrl')],
]);

const ANSI_MAIN: KeySpot[] = [
  ...FUNCTION_ROW,
  ...row(3, 0, NUMBER_ROW),
  ...row(5, 0, [
    ['Tab', 1.5, text('Tab')],
    ...letters('QWERTYUIOP'),
    ['BracketLeft', 1, char('[')],
    ['BracketRight', 1, char(']')],
    ['Backslash', 1.5, char('\\')],
  ]),
  ...row(7, 0, [
    ['CapsLock', 1.75, text('Caps Lock')],
    ...letters('ASDFGHJKL'),
    ['Semicolon', 1, char(';')],
    ['Quote', 1, char("'")],
    ['Enter', 2.25, text('Enter')],
  ]),
  ...row(9, 0, [
    ['ShiftLeft', 2.25, text('Shift')],
    ...letters('ZXCVBNM'),
    ['Comma', 1, char(',')],
    ['Period', 1, char('.')],
    ['Slash', 1, char('/')],
    ['ShiftRight', 2.75, text('Shift')],
  ]),
  ...BOTTOM_ROW,
];

// ISO: a tall Enter, the `#` key (code Backslash) beside it on the home row, and one more key beside a short left Shift.
const ISO_MAIN: KeySpot[] = [
  ...FUNCTION_ROW,
  ...row(3, 0, NUMBER_ROW),
  ...row(5, 0, [['Tab', 1.5, text('Tab')], ...letters('QWERTYUIOP'), ['BracketLeft', 1, char('[')], ['BracketRight', 1, char(']')]]),
  { code: 'Enter', x: 54, y: 5, w: 6, h: 2, label: text('Enter') },
  { code: 'Enter', x: 55, y: 7, w: 5, h: 2, label: text('Enter'), part: true },
  ...row(7, 0, [
    ['CapsLock', 1.75, text('Caps Lock')],
    ...letters('ASDFGHJKL'),
    ['Semicolon', 1, char(';')],
    ['Quote', 1, char("'")],
    ['Backslash', 1, char('#')],
  ]),
  ...row(9, 0, [
    ['ShiftLeft', 1.25, text('Shift')],
    ['IntlBackslash', 1, char('\\')],
    ...letters('ZXCVBNM'),
    ['Comma', 1, char(',')],
    ['Period', 1, char('.')],
    ['Slash', 1, char('/')],
    ['ShiftRight', 2.75, text('Shift')],
  ]),
  ...BOTTOM_ROW,
];

const NAV = 15.25;
const NAV_KEYS: KeySpot[] = [
  ...row(0, NAV, [
    ['PrintScreen', 1, text('PrtSc')],
    ['ScrollLock', 1, text('ScrLk')],
    ['Pause', 1, text('Pause')],
  ]),
  ...row(3, NAV, [
    ['Insert', 1, text('Ins')],
    ['Home', 1, text('Home')],
    ['PageUp', 1, text('PgUp')],
  ]),
  ...row(5, NAV, [
    ['Delete', 1, text('Del')],
    ['End', 1, text('End')],
    ['PageDown', 1, text('PgDn')],
  ]),
];

const ARROWS: KeySpot[] = [
  ...row(9, NAV + 1, [['ArrowUp', 1, text('↑')]]),
  ...row(11, NAV, [
    ['ArrowLeft', 1, text('←')],
    ['ArrowDown', 1, text('↓')],
    ['ArrowRight', 1, text('→')],
  ]),
];

const PAD = 18.5;
const NUMBER_PAD: KeySpot[] = [
  ...row(3, PAD, [
    ['NumLock', 1, text('Num')],
    ['NumpadDivide', 1, char('/')],
    ['NumpadMultiply', 1, char('*')],
    ['NumpadSubtract', 1, char('-')],
  ]),
  ...row(5, PAD, [
    ['Numpad7', 1, char('7')],
    ['Numpad8', 1, char('8')],
    ['Numpad9', 1, char('9')],
  ]),
  ...row(5, PAD + 3, [['NumpadAdd', 1, char('+')]], 4),
  ...row(7, PAD, [
    ['Numpad4', 1, char('4')],
    ['Numpad5', 1, char('5')],
    ['Numpad6', 1, char('6')],
  ]),
  ...row(9, PAD, [
    ['Numpad1', 1, char('1')],
    ['Numpad2', 1, char('2')],
    ['Numpad3', 1, char('3')],
  ]),
  ...row(9, PAD + 3, [['NumpadEnter', 1, text('Enter')]], 4),
  ...row(11, PAD, [
    ['Numpad0', 2, char('0')],
    ['NumpadDecimal', 1, char('.')],
  ]),
];

export const LAYOUTS: Readonly<Record<LayoutId, KeyboardLayout>> = {
  full: { keys: [...ANSI_MAIN, ...NAV_KEYS, ...ARROWS, ...NUMBER_PAD], columns: 90, rows: 13 },
  laptop: { keys: [...ANSI_MAIN, ...ARROWS], columns: 73, rows: 13 },
  iso: { keys: [...ISO_MAIN, ...NAV_KEYS, ...ARROWS, ...NUMBER_PAD], columns: 90, rows: 13 },
};
