/** The part of User-Agent Client Hints this page reads; TypeScript's DOM types do not include it. */
interface UserAgentData {
  brands: { brand: string; version: string }[];
  platform: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    fullVersionList?: { brand: string; version: string }[];
    platformVersion?: string;
    model?: string;
  }>;
}

/** Client hints, present in Chromium browsers only. */
function readHintData(): UserAgentData | undefined {
  return (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
}

/** Browser and operating system names with versions; null where nothing was found. */
export interface BrowserFacts {
  browser: string | null;
  system: string | null;
  /** True when the browser reports a frozen system version, so the name is shown without one. */
  systemVersionHidden: boolean;
}

/** Versions that Safari and Chrome print whatever the real system is. */
const FROZEN_SYSTEMS = [/Macintosh.*Mac OS X 10[._]15(?:[._]7)?\b/, /Android 10[;)]/];

const WINDOWS_NT: Record<string, string> = {
  '6.1': 'Windows 7',
  '6.2': 'Windows 8',
  '6.3': 'Windows 8.1',
  // Windows 11 still says NT 10.0 in the user agent string.
  '10.0': 'Windows 10 or 11',
};

/** Client hints give 13 and above for Windows 11 and lower numbers for Windows 10. */
export function windowsName(platformVersion: string | undefined): string {
  const major = Number.parseInt(platformVersion ?? '', 10);
  if (Number.isNaN(major)) return 'Windows 10 or 11';
  return major >= 13 ? 'Windows 11' : 'Windows 10';
}

const BROWSERS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Edge'],
  [/OPR\/([\d.]+)/, 'Opera'],
  [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'],
  [/(?:Firefox|FxiOS)\/([\d.]+)/, 'Firefox'],
  [/(?:Chrome|CriOS)\/([\d.]+)/, 'Chrome'],
  [/Version\/([\d.]+).*Safari\//, 'Safari'],
];

const SYSTEMS: [RegExp, string][] = [
  [/Android ([\d.]+)/, 'Android'],
  [/iPad.*CPU OS ([\d_]+)/, 'iPadOS'],
  [/(?:iPhone|CPU) OS ([\d_]+)/, 'iOS'],
  [/Mac OS X ([\d_.]+)/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** Names in the user agent string, the only source in Firefox and Safari. */
export function parseUserAgent(userAgent: string, touchPoints = navigator.maxTouchPoints): BrowserFacts {
  const name = (list: [RegExp, string][]) => {
    for (const [pattern, label] of list) {
      const found = pattern.exec(userAgent);
      if (found) return found[1] ? `${label} ${found[1].replaceAll('_', '.')}` : label;
    }
    return null;
  };
  const browser = name(BROWSERS);
  const windows = /Windows NT ([\d.]+)/.exec(userAgent);
  const ntVersion = windows?.[1];
  if (ntVersion !== undefined) return { browser, system: WINDOWS_NT[ntVersion] ?? `Windows NT ${ntVersion}`, systemVersionHidden: false };
  // iPad Safari asks for the desktop site by default and says it is a Mac.
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return { browser, system: 'iPadOS', systemVersionHidden: true };
  // Firefox on Android prints the real version.
  const frozen = FROZEN_SYSTEMS.some((pattern) => pattern.test(userAgent)) && !(/Android/.test(userAgent) && /Firefox/.test(userAgent));
  if (frozen) return { browser, system: /Android/.test(userAgent) ? 'Android' : 'macOS', systemVersionHidden: true };
  return { browser, system: name(SYSTEMS), systemVersionHidden: false };
}

/** Brave says it is Chrome in both the user agent string and the hints; only `navigator.brave` gives it away. */
function asBrave(browser: string | null): string {
  if (browser?.startsWith('Brave ')) return browser;
  const version = browser === null ? undefined : / ([\d.]+)$/.exec(browser)?.[1];
  return version ? `Brave ${version}` : 'Brave';
}

/** Client hints where the browser has them (full versions only with high-entropy values), else the user agent string; Brave is named by its own marker. */
export async function readBrowserFacts(): Promise<BrowserFacts> {
  const facts = await readHintedFacts();
  return 'brave' in navigator ? { ...facts, browser: asBrave(facts.browser) } : facts;
}

async function readHintedFacts(): Promise<BrowserFacts> {
  const parsed = parseUserAgent(navigator.userAgent);
  const data = readHintData();
  if (!data) return parsed;
  const high = await data.getHighEntropyValues?.(['fullVersionList', 'platformVersion']).catch(() => undefined);
  // Brands include made-up "Not A Brand" entries and the engine "Chromium" next to the real browser.
  const real = (high?.fullVersionList ?? data.brands).filter((entry) => !/not.?a.?brand/i.test(entry.brand) && entry.brand !== 'Chromium');
  const brand = real[0] ?? (high?.fullVersionList ?? data.brands).find((entry) => entry.brand === 'Chromium');
  const system = data.platform
    ? data.platform === 'Windows'
      ? windowsName(high?.platformVersion)
      : [data.platform, high?.platformVersion].filter(Boolean).join(' ')
    : null;
  return {
    browser: brand ? `${brand.brand} ${brand.version}` : parsed.browser,
    system: system ?? parsed.system,
    systemVersionHidden: system ? false : parsed.systemVersionHidden,
  };
}

/** The graphics card name, or null where the browser hides it or has no WebGL. */
export function readGraphicsCard(): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return null;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const name: unknown = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    // Browsers cap live WebGL contexts per page; release this one instead of waiting for garbage collection.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return typeof name === 'string' && name !== '' ? name : null;
  } catch {
    return null;
  }
}

/** A model code is the maker's own (such as "2211133G"), not the name on the box; an Apple name is the family, as Apple gives no model. */
export interface DeviceModel {
  kind: 'code' | 'apple';
  name: string;
}

/** Parts of the user agent's system bracket that say what kind of browser it is, not which device. */
const NOT_A_MODEL = /^(?:K|Mobile|Tablet|wv|rv:.*|[a-z]{2}(?:[-_][a-z]{2,4})?)$/i;

/** The model in `Android <version>; <model> Build/` or `Android <version>; <model>)`; null where there is none. */
export function modelFromUserAgent(userAgent: string): string | null {
  const bracket = /Android [\d.]+;([^)]*)/.exec(userAgent)?.[1];
  if (bracket === undefined) return null;
  for (const part of bracket.split(';')) {
    const name = part.replace(/\s*Build\/.*$/, '').trim();
    if (name !== '' && !NOT_A_MODEL.test(name)) return name;
  }
  return null;
}

function appleModel(userAgent: string, touchPoints: number): string | null {
  if (/\biPhone\b/.test(userAgent)) return 'iPhone';
  if (/\biPad\b/.test(userAgent)) return 'iPad';
  if (/\biPod\b/.test(userAgent)) return 'iPod touch';
  // iPad Safari asks for the desktop site by default and says it is a Mac.
  return /Macintosh/.test(userAgent) && touchPoints > 1 ? 'iPad' : null;
}

/** The model code from client hints, or from the user agent string where the browser has no hints; Apple devices give only the family. */
export async function readDeviceModel(): Promise<DeviceModel | null> {
  const apple = appleModel(navigator.userAgent, navigator.maxTouchPoints);
  if (apple !== null) return { kind: 'apple', name: apple };
  const data = readHintData();
  const code = data?.getHighEntropyValues
    ? (await data.getHighEntropyValues(['model']).catch(() => undefined))?.model?.trim()
    : modelFromUserAgent(navigator.userAgent);
  return code ? { kind: 'code', name: code } : null;
}
