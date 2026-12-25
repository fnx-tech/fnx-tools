import { FenixAppProvider } from '@fenix/ui';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import { parseUserAgent, readBrowserFacts } from './browserFacts';
import { DeviceInfoPage } from './DeviceInfoPage';

const FAKED = ['hardwareConcurrency', 'deviceMemory', 'storage', 'connection', 'userAgent', 'maxTouchPoints'];

function fake(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true });
}

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceInfoPage />
    </FenixAppProvider>,
  );
}

function rowOf(label: string) {
  return within(screen.getByRole('row', { name: new RegExp(`^${label}`) }));
}

function valueCell(label: string) {
  return rowOf(label).getAllByRole('cell')[1];
}

beforeEach(() => {
  fake('hardwareConcurrency', 8);
  fake('storage', { estimate: () => Promise.resolve({ quota: 2.5e9 }) });
});

afterEach(() => {
  for (const name of FAKED) Reflect.deleteProperty(navigator, name);
  Reflect.deleteProperty(navigator, 'userAgentData');
  Reflect.deleteProperty(navigator, 'brave');
  window.localStorage.clear();
  resetLanguage();
});

describe('DeviceInfoPage', () => {
  it('shows 8 threads and at least 4 GB of memory', async () => {
    fake('deviceMemory', 4);
    renderPage();
    expect(rowOf('CPU threads').getByText('8')).toBeInTheDocument();
    expect(valueCell('Memory')).toHaveTextContent(/^at least 4 GB$/);
    expect(await rowOf('Storage this site may use').findByText('2.5')).toHaveAttribute('dir', 'ltr');
    expect(valueCell('Storage this site may use')).toHaveTextContent(/^2\.5 GB$/);
  });

  it('says the memory is not shared when deviceMemory is missing', () => {
    renderPage();
    expect(rowOf('Memory').getByText('Not shared by this browser')).toBeInTheDocument();
  });

  it('has a Copy button', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('shows the table in a card straight away, with no Start button', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Copy' }).closest('[data-slot="card"]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('keeps the memory number left to right inside the Arabic phrase', () => {
    fake('deviceMemory', 4);
    chooseLanguage('ar');
    renderPage();
    const number = rowOf('الذاكرة').getByText('4');
    expect(number).toHaveAttribute('dir', 'ltr');
    expect(number.parentElement).toHaveTextContent('4 غيغابايت على الأقل');
  });
});

describe('browser facts', () => {
  it('reads Chrome 120 on Windows NT 10.0 from a user agent string', () => {
    const agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    expect(parseUserAgent(agent)).toEqual({ browser: 'Chrome 120.0.0.0', system: 'Windows 10 or 11', systemVersionHidden: false });
  });

  it('prefers the real brand and platform version from client hints', async () => {
    const versions = [
      { brand: 'Not_A Brand', version: '8.0.0.0' },
      { brand: 'Chromium', version: '120.0.6099.71' },
      { brand: 'Google Chrome', version: '120.0.6099.71' },
    ];
    fake('userAgentData', {
      brands: versions,
      platform: 'Windows',
      getHighEntropyValues: () => Promise.resolve({ fullVersionList: versions, platformVersion: '15.0.0' }),
    });
    expect(await readBrowserFacts()).toEqual({
      browser: 'Google Chrome 120.0.6099.71',
      system: 'Windows 11',
      systemVersionHidden: false,
    });
  });

  const hinted = (platform: string, platformVersion?: string) =>
    fake('userAgentData', {
      brands: [{ brand: 'Google Chrome', version: '120' }],
      platform,
      getHighEntropyValues: () => Promise.resolve({ platformVersion }),
    });

  it.each([
    ['13.0.0', 'Windows 11'],
    ['15.0.0', 'Windows 11'],
    ['10.0.0', 'Windows 10'],
    ['0.3.0', 'Windows 10'],
    [undefined, 'Windows 10 or 11'],
  ])('names Windows platform version %s as %s', async (version, name) => {
    hinted('Windows', version);
    expect((await readBrowserFacts()).system).toBe(name);
  });

  it('says Windows 10 or 11 for Windows NT 10.0 in the user agent string and keeps older names', () => {
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0', 0).system).toBe(
      'Windows 10 or 11',
    );
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 6.1; Win64; x64) Chrome/109.0.0.0', 0).system).toBe('Windows 7');
  });

  it('shows macOS without a version for the frozen Safari 10.15.7', () => {
    const agent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';
    expect(parseUserAgent(agent, 0)).toEqual({ browser: 'Safari 17.2', system: 'macOS', systemVersionHidden: true });
  });

  it('shows Android without a version for the frozen Chrome Android 10 and keeps the real one in Firefox', () => {
    const chrome = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    expect(parseUserAgent(chrome, 5)).toMatchObject({ system: 'Android', systemVersionHidden: true });
    const firefox = 'Mozilla/5.0 (Android 10; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0';
    expect(parseUserAgent(firefox, 5)).toMatchObject({ system: 'Android 10', systemVersionHidden: false });
  });

  it('shows a real Android version from client hints', async () => {
    hinted('Android', '14.0.0');
    expect(await readBrowserFacts()).toMatchObject({ system: 'Android 14.0.0', systemVersionHidden: false });
  });

  it('calls an iPad that reports itself as a Mac iPadOS, and a real Mac stays macOS', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';
    expect(parseUserAgent(mac, 5)).toMatchObject({ system: 'iPadOS', systemVersionHidden: true });
    expect(parseUserAgent(mac, 0).system).toBe('macOS');
  });
});

describe('iPad and Brave names', () => {
  it('calls an iPad that sends a mobile user agent iPadOS with its version, and an iPhone iOS', () => {
    const chromeOnIpad =
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1';
    expect(parseUserAgent(chromeOnIpad, 5)).toMatchObject({ browser: 'Chrome 120.0.6099.119', system: 'iPadOS 17.0' });
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
    expect(parseUserAgent(iphone, 5).system).toBe('iOS 17.0');
  });

  it('names Chrome-based Brave by navigator.brave when the hints list only Chromium', async () => {
    fake('brave', { isBrave: () => Promise.resolve(true) });
    fake('userAgentData', {
      brands: [
        { brand: 'Not_A Brand', version: '8' },
        { brand: 'Chromium', version: '120' },
      ],
      platform: 'Windows',
    });
    expect((await readBrowserFacts()).browser).toBe('Brave 120');
  });

  it('names Brave by navigator.brave where there are no client hints', async () => {
    fake('brave', { isBrave: () => Promise.resolve(true) });
    expect((await readBrowserFacts()).browser).toMatch(/^Brave\b/);
  });

  it('keeps the hinted Brave brand as it is', async () => {
    fake('brave', {});
    fake('userAgentData', { brands: [{ brand: 'Brave', version: '120' }], platform: 'Linux' });
    expect((await readBrowserFacts()).browser).toBe('Brave 120');
  });

  it('does not call a browser Brave without navigator.brave', async () => {
    fake('userAgentData', { brands: [{ brand: 'Chromium', version: '120' }], platform: 'Linux' });
    expect((await readBrowserFacts()).browser).toBe('Chromium 120');
  });
});

describe('DeviceInfoPage readings', () => {
  it('shows the link type only where the browser gives one, and the speed class under its own label', () => {
    fake('connection', { effectiveType: '4g', addEventListener: () => undefined, removeEventListener: () => undefined });
    const { unmount } = renderPage();
    expect(screen.queryByRole('row', { name: /^Connection type/ })).not.toBeInTheDocument();
    expect(valueCell('Estimated speed class')).toHaveTextContent('4g');
    unmount();
    fake('connection', { type: 'wifi', effectiveType: '4g', addEventListener: () => undefined, removeEventListener: () => undefined });
    renderPage();
    expect(valueCell('Connection type')).toHaveTextContent('wifi');
  });

  it('shows 8 GB or more with a note where Chrome caps the memory', () => {
    fake('deviceMemory', 8);
    renderPage();
    expect(valueCell('Memory')).toHaveTextContent(/^8 GB or more$/);
    expect(screen.getByText('This browser does not report memory above 8 GB.')).toBeInTheDocument();
  });

  it('keeps at least for memory under the cap and shows no cap note', () => {
    fake('deviceMemory', 4);
    renderPage();
    expect(screen.queryByText('This browser does not report memory above 8 GB.')).not.toBeInTheDocument();
  });

  it('notes that the system version is hidden when the browser freezes it', async () => {
    fake('userAgentData', undefined);
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
      configurable: true,
    });
    renderPage();
    expect(await screen.findByText('This browser hides the exact system version.')).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'userAgent');
  });
});

describe('Device model row', () => {
  const NOT_SHARED = 'Not shared by this browser';
  const CODE_NOTE = /This is the maker's model code/;
  const APPLE_NOTE = 'Apple does not tell websites which iPhone or iPad model this is.';
  const xiaomi = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

  const hintModel = (model: () => Promise<{ model?: string }>) =>
    fake('userAgentData', { brands: [{ brand: 'Google Chrome', version: '120' }], platform: 'Android', getHighEntropyValues: model });

  it('shows the model code from client hints, with the note that it is a code', async () => {
    fake('userAgent', xiaomi);
    hintModel(() => Promise.resolve({ model: '2211133G' }));
    renderPage();
    expect(await rowOf('Device model').findByText('2211133G')).toBeInTheDocument();
    expect(screen.getByText(CODE_NOTE)).toBeInTheDocument();
    expect(screen.queryByText(APPLE_NOTE)).not.toBeInTheDocument();
  });

  it('says Reading… while the model is being read', () => {
    hintModel(() => new Promise(() => undefined));
    renderPage();
    expect(valueCell('Device model')).toHaveTextContent('Reading…');
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
  });

  it('counts a rejected read as not shared, without a code note', async () => {
    hintModel(() => Promise.reject(new Error('blocked')));
    renderPage();
    expect(await rowOf('Device model').findByText(NOT_SHARED)).toBeInTheDocument();
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
  });

  it('counts an empty model as not shared', async () => {
    hintModel(() => Promise.resolve({ model: '' }));
    renderPage();
    expect(await rowOf('Device model').findByText(NOT_SHARED)).toBeInTheDocument();
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
  });

  it('takes the model from the user agent where the browser has no client hints', async () => {
    fake('userAgent', 'Mozilla/5.0 (Linux; Android 9; SM-G960F Build/PPR1.180610.011) AppleWebKit/537.36 Chrome/70.0 Mobile Safari/537.36');
    renderPage();
    expect(await rowOf('Device model').findByText('SM-G960F')).toBeInTheDocument();
    expect(screen.getByText(CODE_NOTE)).toBeInTheDocument();
  });

  it('takes the model from a user agent that closes the bracket right after it, and skips a locale', async () => {
    fake('userAgent', 'Mozilla/5.0 (Linux; Android 4.4; en-US; Nexus 5) AppleWebKit/537.36 Chrome/40.0 Mobile Safari/537.36');
    renderPage();
    expect(await rowOf('Device model').findByText('Nexus 5')).toBeInTheDocument();
  });

  it('ignores the K that a reduced user agent prints', async () => {
    fake('userAgent', xiaomi);
    renderPage();
    expect(await rowOf('Device model').findByText(NOT_SHARED)).toBeInTheDocument();
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
  });

  it('says not shared for Firefox on Android', async () => {
    fake('userAgent', 'Mozilla/5.0 (Android 13; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0');
    renderPage();
    expect(await rowOf('Device model').findByText(NOT_SHARED)).toBeInTheDocument();
  });

  it('shows iPhone with the note that Apple does not give the model', async () => {
    fake('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148');
    renderPage();
    expect(await rowOf('Device model').findByText('iPhone')).toBeInTheDocument();
    expect(screen.getByText(APPLE_NOTE)).toBeInTheDocument();
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
  });

  it('shows iPad for an iPad that says it is a Mac, with the Apple note', async () => {
    fake('userAgent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.2 Safari/605.1.15');
    fake('maxTouchPoints', 5);
    renderPage();
    expect(await rowOf('Device model').findByText('iPad')).toBeInTheDocument();
    expect(screen.getByText(APPLE_NOTE)).toBeInTheDocument();
  });

  it('says not shared on a computer, with no model note', async () => {
    fake('userAgent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    renderPage();
    expect(await rowOf('Device model').findByText(NOT_SHARED)).toBeInTheDocument();
    expect(screen.queryByText(CODE_NOTE)).not.toBeInTheDocument();
    expect(screen.queryByText(APPLE_NOTE)).not.toBeInTheDocument();
  });

  it('puts the model row in the copied text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    hintModel(() => Promise.resolve({ model: '2211133G' }));
    renderPage();
    await rowOf('Device model').findByText('2211133G');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Device model: 2211133G\n'));
  });
});
