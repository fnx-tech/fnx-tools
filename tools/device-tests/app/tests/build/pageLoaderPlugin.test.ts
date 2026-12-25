import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstPaintScript, pageLoader } from '../../pageLoaderPlugin';

type Hook = { handler: (html: string) => string };

function transform(html: string): string {
  const hook = pageLoader().transformIndexHtml as unknown as Hook;
  return hook.handler(html);
}

describe('page loader build step', () => {
  it('puts the generated loader inside #root of the real index.html', () => {
    const built = transform(fs.readFileSync('index.html', 'utf-8'));
    expect(built).toMatch(/<div id="root">[\s\S]*id="page-loader"[\s\S]*<\/div>/);
    expect(built).toContain('role="status"');
  });

  it('fails loudly when index.html has no empty #root', () => {
    expect(() => transform('<div id="app"></div>')).toThrow(/no empty #root/);
  });
});

function runFirstPaint(languages = ['en', 'ar']) {
  new Function(firstPaintScript(languages))();
}

function systemDark(dark: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: dark, media: query }) as MediaQueryList);
}

function browserLanguages(list: string[]) {
  Object.defineProperty(navigator, 'languages', { value: list, configurable: true });
}

describe('first paint script', () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    Reflect.deleteProperty(navigator, 'languages');
    vi.restoreAllMocks();
  });

  it('is put in the head of the real index.html, before the page', () => {
    const built = transform(fs.readFileSync('index.html', 'utf-8'));
    expect(built.indexOf('<script>')).toBeGreaterThan(-1);
    expect(built.indexOf('<script>')).toBeLessThan(built.indexOf('</head>'));
  });

  it('turns dark on for a saved dark choice', () => {
    window.localStorage.setItem('device-tests.theme', 'dark');
    systemDark(false);
    runFirstPaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('stays light for a saved light choice even when the system is dark', () => {
    window.localStorage.setItem('device-tests.theme', 'light');
    systemDark(true);
    runFirstPaint();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('follows a dark system with no saved choice or an unknown one', () => {
    systemDark(true);
    runFirstPaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    document.documentElement.classList.remove('dark');
    window.localStorage.setItem('device-tests.theme', 'purple');
    runFirstPaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('sets Arabic and right to left from the saved language', () => {
    window.localStorage.setItem('device-tests.language', 'ar');
    runFirstPaint();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('takes the first offered browser language, with a region counting as its base', () => {
    browserLanguages(['fr-FR', 'ar-EG', 'en']);
    runFirstPaint();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('falls back to English, left to right, when the saved or browser language is not offered', () => {
    window.localStorage.setItem('device-tests.language', 'xx');
    browserLanguages(['fr']);
    runFirstPaint();
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('still sets the language when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    browserLanguages(['ar']);
    systemDark(true);
    runFirstPaint();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
