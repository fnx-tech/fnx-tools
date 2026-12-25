import { useEffect, useState } from 'react';

/** The characters of the visitor's own keyboard layout by key code; empty where the browser has no `navigator.keyboard`. */
export type LayoutMap = ReadonlyMap<string, string>;

const EMPTY: LayoutMap = new Map();

// `navigator.keyboard` is not in TypeScript's DOM types; Chromium-based browsers have it, Firefox and Safari do not.
async function readLayoutMap(): Promise<LayoutMap> {
  const keyboard: unknown = Reflect.get(navigator, 'keyboard');
  if (typeof keyboard !== 'object' || keyboard === null || !('getLayoutMap' in keyboard)) return EMPTY;
  const { getLayoutMap } = keyboard;
  if (typeof getLayoutMap !== 'function') return EMPTY;
  const layout: unknown = await getLayoutMap.call(keyboard);
  if (typeof layout !== 'object' || layout === null || !('forEach' in layout) || typeof layout.forEach !== 'function') return EMPTY;
  const characters = new Map<string, string>();
  layout.forEach.call(layout, (character: unknown, code: unknown) => {
    if (typeof character === 'string' && typeof code === 'string' && character !== '') characters.set(code, character);
  });
  return characters;
}

export function useLayoutMap(): LayoutMap {
  const [layout, setLayout] = useState<LayoutMap>(EMPTY);
  useEffect(() => {
    let current = true;
    readLayoutMap()
      .then((next) => {
        if (current) setLayout(next);
      })
      .catch(() => {
        // Some browsers refuse inside a frame; the English caps stay.
      });
    return () => {
      current = false;
    };
  }, []);
  return layout;
}
