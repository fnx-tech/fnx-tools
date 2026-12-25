import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import { LocationPage } from './LocationPage';
import { locationWords as w } from './words';

type Success = (position: GeolocationPosition) => void;

interface Given {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp?: number;
}

function fix(given: Given = {}): GeolocationPosition {
  const coords = {
    latitude: 33.3,
    longitude: 44.3,
    accuracy: 12,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    ...given,
  };
  // The page reads only `coords` and `timestamp`.
  return { coords, timestamp: given.timestamp ?? Date.now() } as unknown as GeolocationPosition;
}

function fakeGeolocation() {
  const fake = {
    asks: [] as { success: Success; options?: PositionOptions }[],
    watch: null as Success | null,
    watchOptions: [] as (PositionOptions | undefined)[],
    getCurrentPosition: vi.fn((success: Success, _failure: unknown, options?: PositionOptions) => {
      fake.asks.push({ success, options });
    }),
    watchPosition: vi.fn((success: Success, _failure: unknown, options?: PositionOptions) => {
      fake.watch = success;
      fake.watchOptions.push(options);
      return 7;
    }),
    clearWatch: vi.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', { value: fake, configurable: true });
  return fake;
}

function answerFirst(geo: ReturnType<typeof fakeGeolocation>, given: Given) {
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  act(() => geo.asks[0]?.success(fix(given)));
}

function readout(key: string) {
  return screen.getByRole('status', { name: w(key) });
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'geolocation');
  window.localStorage.clear();
  resetLanguage();
});

describe('Location readings', () => {
  it('shows heading, altitude, altitude accuracy, speed, fix time and age when given', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, { altitude: 540, altitudeAccuracy: 8, heading: 90, speed: 1.5, timestamp: Date.now() - 4000 });
    expect(readout('location.altitude')).toHaveTextContent('540');
    expect(readout('location.altitude-accuracy')).toHaveTextContent('8');
    expect(readout('location.heading')).toHaveTextContent('90°');
    expect(readout('location.speed')).toHaveTextContent('1.5');
    expect(readout('location.fix-time')).toHaveTextContent(/^\d\d:\d\d:\d\d$/);
    expect(readout('location.age')).toHaveTextContent(/^[3-5] s$/);
    expect(readout('location.took')).toHaveTextContent(/ms$/);
  });

  it('reads not available, never 0, for what the device does not give', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, { heading: Number.NaN });
    for (const key of ['location.altitude', 'location.altitude-accuracy', 'location.heading', 'location.speed']) {
      expect(readout(key)).toHaveTextContent(w('location.empty'));
    }
  });

  it('reads the time taken as not available for a followed fix', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: w('location.follow') }));
    act(() => geo.watch?.(fix()));
    expect(readout('location.took')).toHaveTextContent(w('location.empty'));
  });
});

describe('Location source guess', () => {
  it.each([
    [10, 'location.source.satellite'],
    [200, 'location.source.wifi-or-towers'],
    [5000, 'location.source.network-address'],
  ])('guesses from an accuracy of %s m', (accuracy, key) => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, { accuracy });
    expect(readout('location.source')).toHaveTextContent(w(key));
    expect(screen.getByText(w('location.source-help'))).toBeInTheDocument();
  });

  it('says high accuracy was asked, by default', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, {});
    expect(readout('location.high-asked')).toHaveTextContent(w('location.yes'));
  });

  it('asks again with the other setting when the switch changes', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, {});
    fireEvent.click(screen.getByRole('switch', { name: w('location.high-accuracy') }));
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(geo.asks[1]?.options).toMatchObject({ enableHighAccuracy: false });
    act(() => geo.asks[1]?.success(fix()));
    expect(readout('location.high-asked')).toHaveTextContent(w('location.no'));
  });

  it('restarts the watch with the other setting while following', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: w('location.follow') }));
    fireEvent.click(screen.getByRole('switch', { name: w('location.high-accuracy') }));
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(geo.watchOptions[1]).toMatchObject({ enableHighAccuracy: false });
  });
});

describe('Location plot', () => {
  function twoFixes(geo: ReturnType<typeof fakeGeolocation>, second: Given) {
    answerFirst(geo, {});
    fireEvent.click(screen.getByRole('button', { name: w('location.again') }));
    act(() => geo.asks[1]?.success(fix(second)));
  }

  it('is not drawn for one fix, and is drawn at two', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    answerFirst(geo, {});
    expect(screen.queryByTestId('fix-point')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: w('location.again') }));
    act(() => geo.asks[1]?.success(fix()));
    expect(screen.getAllByTestId('fix-point')).toHaveLength(2);
  });

  it('is drawn from the first fix while following', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: w('location.follow') }));
    act(() => geo.watch?.(fix()));
    expect(screen.getAllByTestId('fix-point')).toHaveLength(1);
  });

  it('puts the first fix at the centre and a later one at its offset in metres', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    // About 111 m north of the first fix.
    twoFixes(geo, { latitude: 33.301 });
    const [first, second] = screen.getAllByTestId('fix-point');
    expect(Number(first?.getAttribute('cx'))).toBeCloseTo(120);
    expect(Number(first?.getAttribute('cy'))).toBeCloseTo(120);
    expect(Number(second?.getAttribute('cx'))).toBeCloseTo(120);
    // extent = 111.2 * 1.2 m over 100 px.
    expect(Number(second?.getAttribute('cy'))).toBeCloseTo(120 - (111.19 / (111.19 * 1.2)) * 100, 0);
    expect(screen.getByRole('img', { name: /111 m north/ })).toBeInTheDocument();
  });

  it('draws the newest accuracy as a circle', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    twoFixes(geo, { latitude: 33.301, accuracy: 30 });
    expect(Number(screen.getByTestId('fix-accuracy').getAttribute('r'))).toBeCloseTo((30 / (111.19 * 1.2)) * 100, 0);
  });

  it('grows the scale bar as the fixes spread', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    twoFixes(geo, { latitude: 33.30005 });
    const near = screen.getByTestId('scale-bar').parentElement?.textContent ?? '';
    fireEvent.click(screen.getByRole('button', { name: w('location.again') }));
    act(() => geo.asks[2]?.success(fix({ latitude: 33.31 })));
    const far = screen.getByTestId('scale-bar').parentElement?.textContent ?? '';
    const metres = (text: string) => Number(/(\d+) (m|م)/.exec(text)?.[1]);
    expect(metres(far)).toBeGreaterThan(metres(near));
  });

  it('keeps north up and east to the right in Arabic', () => {
    chooseLanguage('ar');
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'ابدأ' }));
    act(() => geo.asks[0]?.success(fix()));
    fireEvent.click(screen.getByRole('button', { name: w('location.again') }));
    act(() => geo.asks[1]?.success(fix({ latitude: 33.301, longitude: 44.301 })));
    const [first, second] = screen.getAllByTestId('fix-point');
    expect(Number(second?.getAttribute('cy'))).toBeLessThan(Number(first?.getAttribute('cy')));
    expect(Number(second?.getAttribute('cx'))).toBeGreaterThan(Number(first?.getAttribute('cx')));
    expect(second?.closest('[dir]')).toHaveAttribute('dir', 'ltr');
  });
});
