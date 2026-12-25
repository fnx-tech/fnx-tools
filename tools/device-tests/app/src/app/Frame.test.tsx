import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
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
  window.history.replaceState(null, '', '/device-tests/');
  render(<App tests={[]} />);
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

describe('dark mode switch', () => {
  it('sits in the header', () => {
    startWith(null);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });

  it('puts the dark class on and stores the choice when pressed', () => {
    startWith('light');
    fireEvent.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('takes the dark class off and stores the choice when pressed again', () => {
    startWith('dark');
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });

  it('applies a stored choice on load', () => {
    setSystemDark(false);
    startWith('dark');
    expect(document.documentElement).toHaveClass('dark');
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

describe('footer', () => {
  it('shows the Copyrights line with the company name', () => {
    startWith(null);
    expect(within(screen.getByRole('contentinfo')).getByText(/Fenix Technology/)).toBeInTheDocument();
  });
});

describe('menu brand', () => {
  it("shows the tool's name as the menu's brand", () => {
    startWith(null);
    const brand = screen.getAllByRole('link', { name: /Device tests/ }).find((link) => link.getAttribute('href') === '/device-tests/');
    expect(brand).toBeDefined();
    expect(brand).toHaveTextContent('fnx.tools');
  });
});

describe('header brand', () => {
  it("shows the tool's name in the header on a phone", () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('max-width:839.98px'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    );
    startWith(null);
    expect(within(screen.getByRole('banner')).getByRole('link', { name: /Device tests/ })).toHaveAttribute('href', '/device-tests/');
  });

  it('leaves the name to the menu on a wider screen', () => {
    setSystemDark(false);
    startWith(null);
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: /Device tests/ })).toBeNull();
  });
});

describe('menu', () => {
  it('lists the entries with no group heading of their own', () => {
    startWith(null);
    const navs = screen.getAllByRole('navigation');
    for (const nav of navs) expect(within(nav).queryByText('Tests')).toBeNull();
  });
});
