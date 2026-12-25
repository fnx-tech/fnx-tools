import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import { LocationPage } from './LocationPage';
import { locationWords } from './words';

type Success = (position: GeolocationPosition) => void;
type Failure = (error: GeolocationPositionError) => void;

function positionAt(latitude: number, longitude: number, accuracy: number): GeolocationPosition {
  const coords = { latitude, longitude, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null };
  // The page reads only `coords` and `timestamp`; the rest of the browser types is not needed by the fake.
  return { coords, timestamp: 0 } as unknown as GeolocationPosition;
}

function errorOf(code: number): GeolocationPositionError {
  // A plain object with the three code constants the page compares against.
  return { code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as unknown as GeolocationPositionError;
}

function fakeGeolocation() {
  const fake = {
    current: null as { success: Success; failure: Failure; options?: PositionOptions } | null,
    watch: null as Success | null,
    getCurrentPosition: vi.fn((success: Success, failure: Failure, options?: PositionOptions) => {
      fake.current = { success, failure, options };
    }),
    watchFailure: null as Failure | null,
    watchOptions: undefined as PositionOptions | undefined,
    watchPosition: vi.fn((success: Success, failure: Failure, options?: PositionOptions) => {
      fake.watch = success;
      fake.watchFailure = failure;
      fake.watchOptions = options;
      return 7;
    }),
    clearWatch: vi.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', { value: fake, configurable: true });
  return fake;
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'geolocation');
  window.localStorage.clear();
  resetLanguage();
});

describe('LocationPage', () => {
  it('asks for nothing until Start, then asks with high accuracy and a 15 second limit', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(geo.current?.options).toMatchObject({ enableHighAccuracy: true, timeout: 15000 });
  });

  it('offers one Start before anything runs, and Stop once it has', () => {
    fakeGeolocation();
    render(<LocationPage />);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('shows latitude, longitude and accuracy left to right', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.success(positionAt(33.312805, 44.361488, 12)));
    const latitude = screen.getByRole('status', { name: locationWords('location.latitude') });
    const longitude = screen.getByRole('status', { name: locationWords('location.longitude') });
    const accuracy = screen.getByRole('status', { name: locationWords('location.accuracy') });
    expect(latitude).toHaveTextContent('33.312805');
    expect(longitude).toHaveTextContent('44.361488');
    expect(accuracy).toHaveTextContent('12');
    for (const readout of [latitude, longitude, accuracy]) expect(readout.querySelector('bdi')).toHaveAttribute('dir', 'ltr');
  });

  it('shows the refused panel for error code 1', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.failure(errorOf(1)));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says the position is unavailable for code 2', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.failure(errorOf(2)));
    expect(screen.getByText(locationWords('location.unavailable'))).toBeInTheDocument();
  });

  it('says the request timed out for code 3', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.failure(errorOf(3)));
    expect(screen.getByText(locationWords('location.timeout'))).toBeInTheDocument();
  });

  it('follows the position and clears the watch when the page is left', () => {
    const geo = fakeGeolocation();
    const page = render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: locationWords('location.follow') }));
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
    act(() => geo.watch?.(positionAt(33.312805, 44.361488, 12)));
    act(() => geo.watch?.(positionAt(33.313805, 44.361488, 12)));
    expect(screen.getByRole('status', { name: locationWords('location.moved') })).toHaveTextContent('111');
    page.unmount();
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
  });

  it('removes the unavailable alert when Stop is pressed', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: locationWords('location.follow') }));
    act(() => geo.watchFailure?.(errorOf(2)));
    expect(screen.getByText(locationWords('location.unavailable'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByText(locationWords('location.unavailable'))).toBeNull();
  });

  it('disables Find again while following and enables it again when following stops', () => {
    fakeGeolocation();
    render(<LocationPage />);
    const follow = screen.getByRole('switch', { name: locationWords('location.follow') });
    fireEvent.click(follow);
    expect(screen.getByRole('button', { name: locationWords('location.again') })).toBeDisabled();
    fireEvent.click(follow);
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });

  it('labels the button Find again once a reading is shown', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.success(positionAt(33.312805, 44.361488, 12)));
    expect(screen.getByRole('button', { name: locationWords('location.again') })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('clears an earlier error when a fresh reading arrives while following', () => {
    const geo = fakeGeolocation();
    const page = render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: locationWords('location.follow') }));
    act(() => geo.watchFailure?.(errorOf(3)));
    expect(screen.getByText(locationWords('location.timeout'))).toBeInTheDocument();
    act(() => geo.watch?.(positionAt(33.312805, 44.361488, 12)));
    expect(screen.queryByText(locationWords('location.timeout'))).toBeNull();
    page.unmount();
  });

  it('follows with high accuracy and no time limit, so a device standing still is not reported as timed out', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('switch', { name: locationWords('location.follow') }));
    expect(geo.watchOptions).toMatchObject({ enableHighAccuracy: true });
    expect(geo.watchOptions?.timeout).toBeUndefined();
  });

  it('cancels a pending ask when Follow is turned on, and drops its late answer', () => {
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const pending = geo.current;
    fireEvent.click(screen.getByRole('switch', { name: locationWords('location.follow') }));
    expect(screen.queryByText(locationWords('location.asking'))).toBeNull();
    expect(screen.getByText(locationWords('location.status.following'))).toBeInTheDocument();
    act(() => pending?.failure(errorOf(3)));
    expect(screen.queryByText(locationWords('location.timeout'))).toBeNull();
  });

  it('announces the asking text as a status', () => {
    fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByText(locationWords('location.asking'))).toHaveAttribute('role', 'status');
  });

  it('shows the units in Arabic', () => {
    chooseLanguage('ar');
    const geo = fakeGeolocation();
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'ابدأ' }));
    act(() => geo.current?.success(positionAt(33.312805, 44.361488, 12)));
    expect(screen.getByRole('status', { name: 'الدقة' })).toHaveTextContent('12 م');
    expect(screen.getByText('12')).toHaveAttribute('dir', 'ltr');
  });

  it('copies the coordinates', async () => {
    const geo = fakeGeolocation();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<LocationPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => geo.current?.success(positionAt(33.312805, 44.361488, 12)));
    fireEvent.click(screen.getByRole('button', { name: locationWords('location.copy') }));
    expect(writeText).toHaveBeenCalledWith('33.312805, 44.361488');
    expect(await screen.findByText(locationWords('location.copied'))).toHaveAttribute('role', 'status');
    Reflect.deleteProperty(navigator, 'clipboard');
  });
});
