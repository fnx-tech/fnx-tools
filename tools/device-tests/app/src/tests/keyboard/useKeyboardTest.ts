import { useEffect, useRef, useState } from 'react';
import { usePageCleanup } from '../../shared';
import { codeOfCharacter } from './charCode';
import type { LayoutMap } from './useLayoutMap';

export interface LastKey {
  key: string;
  code: string;
  location: number;
  repeat: boolean;
}

export interface KeyboardTest {
  running: boolean;
  held: ReadonlySet<string>;
  pressed: ReadonlySet<string>;
  last: LastKey | null;
  /** True once a key arrived with a real key code: a physical keyboard is attached. */
  hardware: boolean;
  /** Marks the keys that type `text`, for on-screen keyboards that send no key codes. */
  typed: (text: string) => void;
  start: () => void;
  stop: () => void;
  reset: () => void;
}

// The keys that scroll the page or move focus; PageUp, PageDown, Home and End scroll it; F-keys reload, search or open tools; Enter and Space click the focused Stop button.
const PAGE_MOVING = /^(Tab|Space|Enter|NumpadEnter|Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End|F([1-9]|1[0-9]|2[0-4]))$/;

const NONE: ReadonlySet<string> = new Set();

function withCode(set: ReadonlySet<string>, code: string): ReadonlySet<string> {
  return set.has(code) ? set : new Set(set).add(code);
}

function withoutCode(set: ReadonlySet<string>, code: string): ReadonlySet<string> {
  if (!set.has(code)) return set;
  const next = new Set(set);
  next.delete(code);
  return next;
}

export function useKeyboardTest(characters: LayoutMap): KeyboardTest {
  const [running, setRunning] = useState(false);
  const [held, setHeld] = useState<ReadonlySet<string>>(NONE);
  const [pressed, setPressed] = useState<ReadonlySet<string>>(NONE);
  const [last, setLast] = useState<LastKey | null>(null);
  const [hardware, setHardware] = useState(false);
  const escapes = useRef(0);

  const stop = () => {
    setRunning(false);
    setHeld(NONE);
  };

  usePageCleanup(stop);

  const typed = (text: string) => {
    for (const character of text) {
      const code = codeOfCharacter(character, characters);
      if (code === null) continue;
      setPressed((current) => withCode(current, code));
      setLast({ key: code === 'Backspace' || code === 'Enter' ? code : character, code, location: 0, repeat: false });
    }
  };

  // The listeners below subscribe once per run and read the newest `typed` through this ref.
  const latestTyped = useRef(typed);
  useEffect(() => {
    latestTyped.current = typed;
  });

  useEffect(() => {
    if (!running) return;
    const handleDown = (event: KeyboardEvent) => {
      if (PAGE_MOVING.test(event.code)) event.preventDefault();
      // An empty code comes from IME composition and on-screen keyboards: a typed character lights its key, anything else has no key to mark.
      if (event.code === '') {
        if (event.key.length === 1) latestTyped.current(event.key);
        return;
      }
      setHardware(true);
      setHeld((current) => withCode(current, event.code));
      setPressed((current) => withCode(current, event.code));
      setLast({ key: event.key, code: event.code, location: event.location, repeat: event.repeat });
      if (event.code !== 'Escape') {
        escapes.current = 0;
        return;
      }
      if (event.repeat) return;
      escapes.current += 1;
      if (escapes.current >= 2) {
        setRunning(false);
        setHeld(NONE);
      }
    };
    const handleUp = (event: KeyboardEvent) => {
      // Firefox on Windows opens its menu bar on Alt keyup.
      if (PAGE_MOVING.test(event.code) || event.key === 'Alt') event.preventDefault();
      // macOS sends no keyup for keys released while Meta is held.
      if (event.key === 'Meta') {
        setHeld(NONE);
        return;
      }
      setHeld((current) => withoutCode(current, event.code));
    };
    // A key held while the window loses focus never sends its keyup.
    const handleBlur = () => setHeld(NONE);
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [running]);

  return {
    running,
    held,
    pressed,
    last,
    hardware,
    typed: (text) => {
      if (running) typed(text);
    },
    start: () => {
      escapes.current = 0;
      setRunning(true);
    },
    stop,
    reset: () => {
      setHeld(NONE);
      setPressed(NONE);
      setLast(null);
    },
  };
}
