import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { buildInfo } from './about/buildInfo';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from './language/languageStore';
import { resetThemeMode, THEME_STORAGE_KEY } from './theme/themeStore';

function setSystemDark(dark: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: dark && query.includes('prefers-color-scheme: dark'),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

function startWith(stored: string | null) {
  if (stored !== null) window.localStorage.setItem(THEME_STORAGE_KEY, stored);
  resetThemeMode();
  window.history.replaceState(null, '', '/speed-test/');
  render(<App />);
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  resetLanguage();
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('frame', () => {
  it('shows the tool name, the language switch and the theme switch', () => {
    startWith(null);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: /Internet speed test/ })).toHaveAttribute('href', '/speed-test/');
    expect(within(header).getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: /العربية/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Internet speed test/ })).toBeInTheDocument();
  });

  it('switches to Arabic, right to left, and keeps the choice', () => {
    startWith(null);
    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ar');
    expect(screen.getByRole('heading', { level: 1, name: /اختبار سرعة الإنترنت/ })).toBeInTheDocument();
  });

  it('shows the Copyrights line with the company name in the footer', () => {
    startWith(null);
    expect(within(screen.getByRole('contentinfo')).getByText(/Fenix Technology/)).toBeInTheDocument();
  });

  it('the footer shows the version and opens the About dialog', () => {
    startWith(null);
    const line = within(screen.getByRole('contentinfo')).getByRole('button', { name: `Version ${buildInfo.version}` });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(line);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('dark mode switch', () => {
  it('puts the dark class on and stores the choice when pressed', () => {
    startWith('light');
    fireEvent.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('follows the system setting when nothing is stored', () => {
    setSystemDark(true);
    startWith(null);
    expect(document.documentElement).toHaveClass('dark');
  });

  it('stays light when nothing is stored and the system is light', () => {
    setSystemDark(false);
    startWith(null);
    expect(document.documentElement).not.toHaveClass('dark');
  });
});
