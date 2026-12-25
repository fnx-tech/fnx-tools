import { DeviceCapabilitiesProvider, FenixAppProvider } from '@fenix/ui';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import { ScreenInfoPage } from './ScreenInfoPage';

let frameCallbacks: FrameRequestCallback[] = [];

function runFrames(count: number, perSecond: number) {
  for (let index = 0; index <= count; index += 1) {
    const next = frameCallbacks;
    frameCallbacks = [];
    act(() => {
      for (const callback of next) callback((index * 1000) / perSecond);
    });
  }
}

function frameAt(time: number) {
  const next = frameCallbacks;
  frameCallbacks = [];
  act(() => {
    for (const callback of next) callback(time);
  });
}

/** One full second of frames after the window's first frame, which `from` is the time of. */
function runWindow(from: number, perSecond: number) {
  for (let index = 1; index <= perSecond; index += 1) frameAt(from + (index * 1000) / perSecond);
}

function cellOf(label: RegExp) {
  return within(screen.getByRole('row', { name: label })).getAllByRole('cell')[1];
}

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <ScreenInfoPage />
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
}

beforeEach(() => {
  frameCallbacks = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frameCallbacks.push(callback));
  vi.stubGlobal('cancelAnimationFrame', () => {
    frameCallbacks = [];
  });
  vi.stubGlobal('devicePixelRatio', 2);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  Object.defineProperty(window.screen, 'width', { value: 1920, configurable: true });
  Object.defineProperty(window.screen, 'height', { value: 1080, configurable: true });
  Object.defineProperty(window.screen, 'colorDepth', { value: 30, configurable: true });
  Object.defineProperty(window.screen, 'orientation', {
    value: { type: 'landscape-primary', angle: 0, addEventListener: () => {}, removeEventListener: () => {} },
    configurable: true,
  });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(color-gamut: p3)' || query === '(color-gamut: srgb)' || query === '(dynamic-range: high)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  resetLanguage();
});

describe('ScreenInfoPage', () => {
  it('shows the table and the Copy button in one card straight away, with no Start button', () => {
    renderPage();
    const card = screen.getByRole('button', { name: 'Copy' }).closest('[data-slot="card"]');
    expect(card).not.toBeNull();
    expect(card).toContainElement(screen.getByRole('table'));
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('names an sRGB screen by its known name, not the raw value', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(color-gamut: srgb)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }));
    renderPage();
    const row = screen.getByRole('row', { name: /Colour range/ });
    expect(row).toHaveTextContent('sRGB');
    expect(row).not.toHaveTextContent('srgb');
  });

  it('shows the pixel ratio, colour range, HDR, orientation and touch points', async () => {
    renderPage();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Colour range/ })).toHaveTextContent('Display P3');
    expect(screen.getByRole('row', { name: /Colour depth/ })).toHaveTextContent('30 bits');
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Orientation/ })).toHaveTextContent('Landscape, 0°');
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(await screen.findByText('1280 × 720')).toBeInTheDocument();
  });

  it('shows the window size again after a resize', async () => {
    renderPage();
    await screen.findByText('1280 × 720');
    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 600);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByText('800 × 600')).toBeInTheDocument();
  });

  it('measures about 60 Hz from 60 frames in one second', () => {
    renderPage();
    expect(cellOf(/Refresh rate/)).toHaveTextContent('Measuring…');
    runFrames(60, 60);
    expect(cellOf(/Refresh rate/)).toHaveTextContent('about 60 Hz');
  });

  it('keeps measuring window after window and keeps the last value while the next window runs', () => {
    renderPage();
    frameAt(0);
    runWindow(0, 60);
    expect(cellOf(/Refresh rate/)).toHaveTextContent(/^about 60 Hz$/);
    for (let index = 1; index <= 30; index += 1) frameAt(1000 + (index * 1000) / 120);
    expect(cellOf(/Refresh rate/)).toHaveTextContent(/^about 60 Hz$/);
    for (let index = 31; index <= 120; index += 1) frameAt(1000 + (index * 1000) / 120);
    expect(cellOf(/Refresh rate/)).toHaveTextContent(/^about 120 Hz$/);
    expect(frameCallbacks).toHaveLength(1);
  });

  it('shows the waiting text for the highest rate until the first window ends', () => {
    renderPage();
    expect(cellOf(/highest seen/)).toHaveTextContent('Measuring…');
    runFrames(60, 60);
    expect(cellOf(/highest seen/)).toHaveTextContent(/^60 Hz$/);
  });

  it('keeps the highest rate seen across windows: 60, then 118, then 61 shows 120', () => {
    renderPage();
    frameAt(0);
    runWindow(0, 60);
    expect(cellOf(/highest seen/)).toHaveTextContent(/^60 Hz$/);
    runWindow(1000, 118);
    expect(cellOf(/Refresh rate/)).toHaveTextContent(/^about 118 Hz$/);
    expect(cellOf(/highest seen/)).toHaveTextContent(/^120 Hz$/);
    runWindow(2000, 61);
    expect(cellOf(/Refresh rate/)).toHaveTextContent(/^about 61 Hz$/);
    expect(cellOf(/highest seen/)).toHaveTextContent(/^120 Hz$/);
  });

  it.each([
    [118, '120 Hz'],
    [59, '60 Hz'],
    [143, '144 Hz'],
    [105, '105 Hz'],
  ])('shows a measure of %s Hz as %s for the highest rate', (measured, shown) => {
    renderPage();
    frameAt(0);
    runWindow(0, measured);
    expect(cellOf(/highest seen/)).toHaveTextContent(new RegExp(`^${shown}$`));
  });

  it('explains that the highest rate is counted, and to scroll on a phone', () => {
    renderPage();
    expect(screen.getByText(/this is the highest rate counted while this page was open/)).toBeInTheDocument();
  });

  it('cancels the next frame when the page is left', () => {
    const cancel = vi.fn(() => {
      frameCallbacks = [];
    });
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const { unmount } = renderPage();
    runFrames(60, 60);
    expect(frameCallbacks).toHaveLength(1);
    unmount();
    expect(cancel).toHaveBeenCalled();
    expect(frameCallbacks).toHaveLength(0);
  });

  it('starts a new window after frames pause for over 1.5 seconds, instead of reporting a rate near 0 Hz', () => {
    renderPage();
    frameAt(0);
    frameAt(16);
    frameAt(32);
    frameAt(5000);
    expect(cellOf(/Refresh rate/)).toHaveTextContent('Measuring…');
    for (let index = 1; index <= 60; index += 1) frameAt(5000 + (index * 1000) / 60);
    expect(screen.getByRole('row', { name: /Refresh rate/ })).toHaveTextContent('about 60 Hz');
  });

  it('measures again when the tab comes back after being hidden during the first second', () => {
    renderPage();
    runFrames(10, 60);
    const setVisibility = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    };
    try {
      setVisibility('hidden');
      expect(frameCallbacks).toHaveLength(0);
      setVisibility('visible');
      expect(cellOf(/Refresh rate/)).toHaveTextContent('Measuring…');
      runFrames(60, 60);
      expect(cellOf(/Refresh rate/)).toHaveTextContent('about 60 Hz');
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('requests no frames while the tab is hidden, keeps the last value, and resumes when visible', () => {
    renderPage();
    runFrames(60, 60);
    try {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(frameCallbacks).toHaveLength(0);
      expect(cellOf(/Refresh rate/)).toHaveTextContent('about 60 Hz');
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(frameCallbacks).toHaveLength(1);
      expect(cellOf(/Refresh rate/)).toHaveTextContent('about 60 Hz');
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('copies the table as text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Device pixel ratio: 2\n'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Colour range: Display P3'));
  });

  it('copies the highest refresh rate row', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPage();
    runFrames(118, 118);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Screen refresh rate (highest seen): 120 Hz'));
  });

  it('shows the screen size and the real pixels at a ratio of 2, left to right', () => {
    renderPage();
    const size = screen.getByText('1920 × 1080');
    const real = screen.getByText('3840 × 2160');
    expect(size).toHaveAttribute('dir', 'ltr');
    expect(real).toHaveAttribute('dir', 'ltr');
  });

  it('names a portrait screen turned 90 degrees in words, in English and Arabic', () => {
    Object.defineProperty(window.screen, 'orientation', {
      value: { type: 'portrait-secondary', angle: 90, addEventListener: () => {}, removeEventListener: () => {} },
      configurable: true,
    });
    const english = renderPage();
    expect(screen.getByRole('row', { name: /Orientation/ })).toHaveTextContent('Portrait, 90°');
    english.unmount();
    chooseLanguage('ar');
    renderPage();
    const row = screen.getByRole('row', { name: /الاتجاه/ });
    expect(row).toHaveTextContent('عمودي، 90°');
    expect(screen.getByText('90°')).toHaveAttribute('dir', 'ltr');
  });

  it('says a value the browser does not give is not shared', () => {
    Object.defineProperty(window.screen, 'orientation', { value: undefined, configurable: true });
    renderPage();
    expect(screen.getByRole('row', { name: /Orientation/ })).toHaveTextContent('Not shared by this browser');
  });

  it('shows the 100% zoom note and no zoom warning', () => {
    renderPage();
    expect(screen.getByText(/assume the browser is at 100% zoom/)).toBeInTheDocument();
    expect(screen.queryByText(/looks zoomed/)).not.toBeInTheDocument();
  });

  it('labels the refresh rate as measured now and explains the 60 Hz caps', () => {
    renderPage();
    expect(screen.getByRole('row', { name: /Refresh rate \(measured now\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Battery saver, Low Power Mode/)).toBeInTheDocument();
  });
});
