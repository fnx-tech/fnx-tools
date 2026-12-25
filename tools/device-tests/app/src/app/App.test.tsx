import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Activity } from 'lucide-react';
import { lazy } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { folderWords } from './language/folderWords';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from './language/languageStore';
import { discoverTests } from './registry/discoverTests';
import type { DefinitionModule } from './registry/testDefinition';

const fakeWords = folderWords(
  { 'fake.title': 'Fake test', 'fake.summary': 'Checks nothing.', 'fake.body': 'Fake page body' },
  { ar: { 'fake.body': 'نص الصفحة' } },
);

function FakePage() {
  return <p>{fakeWords('fake.body')}</p>;
}

const fakeFolders: Record<string, DefinitionModule> = {
  '../../tests/fake-test/definition.ts': {
    definition: {
      id: 'fake-test',
      order: 1,
      icon: Activity,
      titleKey: 'fake.title',
      summaryKey: 'fake.summary',
      words: fakeWords,
      Page: lazy(() => Promise.resolve({ default: FakePage })),
    },
  },
};
const tests = discoverTests(fakeFolders);

function BrokenPage(): never {
  throw new Error('broken on purpose');
}

const brokenTests = discoverTests({
  '../../tests/broken-test/definition.ts': {
    definition: {
      id: 'broken-test',
      order: 1,
      icon: Activity,
      titleKey: 'fake.title',
      summaryKey: 'fake.summary',
      words: fakeWords,
      Page: lazy(() => Promise.resolve({ default: BrokenPage })),
    },
  },
});

const introTests = discoverTests({
  '../../tests/fake-test/definition.ts': {
    definition: {
      id: 'fake-test',
      order: 1,
      icon: Activity,
      titleKey: 'fake.title',
      summaryKey: 'fake.summary',
      introKey: 'fake.intro',
      words: folderWords(
        { 'fake.title': 'Fake test', 'fake.summary': 'Checks nothing.', 'fake.intro': 'Says what the fake test does.' },
        {},
      ),
      Page: lazy(() => Promise.resolve({ default: FakePage })),
    },
  },
});

function setBrowserLanguages(languages: string[]) {
  Object.defineProperty(navigator, 'languages', { value: languages, configurable: true });
}

function openAt(path: string) {
  window.history.replaceState(null, '', path);
}

beforeEach(() => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  resetLanguage();
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'languages');
  window.localStorage.clear();
});

describe('App', () => {
  it('lists every registered test in the menu and opens one', async () => {
    openAt('/device-tests/');
    render(<App tests={tests} />);
    expect(screen.getAllByRole('link', { name: /Home/ }).length).toBeGreaterThan(0);
    const links = screen.getAllByRole('link', { name: /Fake test/ });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute('href', '/device-tests/fake-test');

    fireEvent.click(links[0] as HTMLElement);
    expect(await screen.findByRole('heading', { level: 1, name: 'Fake test' })).toBeInTheDocument();
    expect(await screen.findByText('Fake page body')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/device-tests/fake-test');
  });

  it('follows back and forward', async () => {
    openAt('/device-tests/fake-test');
    render(<App tests={tests} />);
    expect(await screen.findByText('Fake page body')).toBeInTheDocument();
    act(() => {
      window.history.replaceState(null, '', '/device-tests/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Device tests' })).toBeInTheDocument();
  });

  it('shows a not-found screen with a way home, and no home cards, for a test that does not exist', () => {
    openAt('/device-tests/no-such-test');
    render(<App tests={tests} />);
    expect(screen.getByText('This test does not exist.')).toBeInTheDocument();
    const content = within(document.getElementById('page-content') as HTMLElement);
    expect(content.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/device-tests/');
    expect(content.queryByRole('link', { name: /Fake test/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Device tests' })).toBeInTheDocument();
  });

  it('offers a skip link first that moves focus to the page', () => {
    openAt('/device-tests/');
    render(<App tests={tests} />);
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(document.querySelector('a')).toBe(skip);
    fireEvent.click(skip);
    expect(document.activeElement).toContainElement(screen.getByRole('heading', { level: 1, name: 'Device tests' }));
  });

  it('turns the page right to left in Arabic', () => {
    openAt('/device-tests/');
    render(<App tests={tests} />);
    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ar');
    expect(screen.getByRole('heading', { level: 1, name: 'اختبارات الجهاز' })).toBeInTheDocument();
  });

  it('shows the not-found screen for an address with a broken escape', () => {
    openAt('/device-tests/%E0%A4%A');
    render(<App tests={tests} />);
    expect(screen.getByText('This test does not exist.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Device tests' })).toBeInTheDocument();
  });

  it("shows Fenix's recovery screen when a test page crashes, and Go back opens home", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    openAt('/device-tests/broken-test');
    render(<App tests={brokenTests} />);
    expect(await screen.findByRole('button', { name: 'Reload' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(window.location.pathname).toBe('/device-tests/');
    expect(screen.getByRole('heading', { level: 1, name: 'Device tests' })).toBeInTheDocument();
  });

  it("puts the test's intro under its title and not again in the page", async () => {
    openAt('/device-tests/fake-test');
    render(<App tests={introTests} />);
    expect(await screen.findByText('Fake page body')).toBeInTheDocument();
    const title = screen.getByRole('heading', { level: 1, name: 'Fake test' }).closest('[data-slot="page-title"]');
    expect(title).toHaveTextContent('Says what the fake test does.');
    expect(screen.getAllByText('Says what the fake test does.')).toHaveLength(1);
  });

  it('puts the home intro under the home title', () => {
    openAt('/device-tests/');
    render(<App tests={tests} />);
    const title = screen.getByRole('heading', { level: 1, name: 'Device tests' }).closest('[data-slot="page-title"]');
    expect(title?.querySelector('[data-slot="page-title-subtitle"]')).toHaveTextContent('Nothing leaves your device.');
    expect(title?.querySelector('[data-slot="page-title-icon"] svg')).not.toBeNull();
  });

  it("changes a page's words when the language changes", async () => {
    openAt('/device-tests/fake-test');
    render(<App tests={tests} />);
    expect(await screen.findByText('Fake page body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(await screen.findByText('نص الصفحة')).toBeInTheDocument();
    expect(screen.queryByText('Fake page body')).not.toBeInTheDocument();
  });
});

describe('first language', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('picks Arabic for any Arabic browser language', () => {
    setBrowserLanguages(['ar-IQ', 'en']);
    resetLanguage();
    openAt('/device-tests/');
    render(<App tests={tests} />);
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('picks English for a language the app does not offer', () => {
    setBrowserLanguages(['fr']);
    resetLanguage();
    openAt('/device-tests/');
    render(<App tests={tests} />);
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(screen.getByRole('heading', { level: 1, name: 'Device tests' })).toBeInTheDocument();
  });

  it('still switches language when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setBrowserLanguages(['en']);
    resetLanguage();
    openAt('/device-tests/');
    render(<App tests={tests} />);
    fireEvent.click(screen.getByRole('button', { name: /العربية/ }));
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(screen.getByRole('heading', { level: 1, name: 'اختبارات الجهاز' })).toBeInTheDocument();
  });
});
