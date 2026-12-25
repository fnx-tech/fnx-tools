import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BubbleLevel } from './BubbleLevel';
import { SensorsPage } from './SensorsPage';

function readoutOf(label: string): string {
  const row = screen.getByText(label).closest('tr');
  if (!(row instanceof HTMLElement)) throw new Error(`no readout for ${label}`);
  return within(row).getByTestId('value').textContent ?? '';
}

function orientationEvent(beta: number, gamma: number): Event {
  return Object.assign(new Event('deviceorientation'), { alpha: 0, beta, gamma });
}

/** Makes the browser an iPhone, the only place a tap permission is asked. */
function asIPhone() {
  Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', configurable: true });
}

/** Makes `DeviceMotionEvent.requestPermission` wait until the returned function is called. */
function pendingPermission(): () => Promise<void> {
  asIPhone();
  let answer: (value: string) => void = () => {};
  const requestPermission = () =>
    new Promise<string>((resolve) => {
      answer = resolve;
    });
  vi.stubGlobal('DeviceMotionEvent', Object.assign(class extends Event {}, { requestPermission }));
  return async () => {
    await act(async () => answer('granted'));
  };
}

function sensorListenersAdded(add: { mock: { calls: unknown[][] } }): number {
  return add.mock.calls.filter((call) => call[0] === 'deviceorientation' || call[0] === 'devicemotion').length;
}

describe('SensorsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('DeviceMotionEvent', class extends Event {});
    vi.stubGlobal('DeviceOrientationEvent', class extends Event {});
    vi.stubGlobal('isSecureContext', true);
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'userAgent');
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('offers one large Start before anything runs, and Stop once it has', async () => {
    render(<SensorsPage />);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('shows beta and gamma from an orientation event', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(orientationEvent(10, -5));
    });
    expect(readoutOf('Beta (front to back)')).toBe('10°');
    expect(readoutOf('Gamma (left to right)')).toBe('-5°');
  });

  it('does not announce the live values, which change on every event', async () => {
    const { container } = render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(orientationEvent(10, -5));
    });
    expect(readoutOf('Beta (front to back)')).toBe('10°');
    expect(container.querySelector('[aria-live]')).toBeNull();
  });

  it('says no readings after 2 seconds without an event', async () => {
    vi.useFakeTimers();
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.queryByText(/No readings yet/)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/No readings yet/)).toBeInTheDocument();
  });

  it('says no readings as one muted status line', async () => {
    vi.useFakeTimers();
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    const line = screen.getByRole('status');
    expect(line).toHaveAttribute('data-look', 'line');
    expect(line).toHaveTextContent(/No readings yet/);
  });

  it('puts the readings in a table grouped under orientation, motion and other sensors', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    const table = screen.getByRole('table');
    for (const name of ['Orientation (degrees)', 'Motion', 'Other sensors']) expect(within(table).getByText(name)).toBeInTheDocument();
    expect(within(table).getByText('Beta (front to back)')).toBeInTheDocument();
    expect(within(table).getByText('Magnetometer: not available in this browser.')).toBeInTheDocument();
  });

  it('removes its listeners when the page is left', async () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    unmount();
    const removed = remove.mock.calls.map((call) => call[0]);
    expect(removed).toContain('deviceorientation');
    expect(removed).toContain('devicemotion');
  });

  it('shows the refused panel when the iPhone permission is denied', async () => {
    asIPhone();
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class extends Event {}, { requestPermission: () => Promise.resolve('denied') }));
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('starts both iPhone permission requests inside the tap, before either answers', () => {
    asIPhone();
    const motion = vi.fn(() => new Promise<string>(() => {}));
    const orientation = vi.fn(() => new Promise<string>(() => {}));
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class extends Event {}, { requestPermission: motion }));
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class extends Event {}, { requestPermission: orientation }));
    render(<SensorsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(motion).toHaveBeenCalledTimes(1);
    expect(orientation).toHaveBeenCalledTimes(1);
  });

  it('shows the refused panel when only the second iPhone permission is denied', async () => {
    asIPhone();
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class extends Event {}, { requestPermission: () => Promise.resolve('granted') }));
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class extends Event {}, { requestPermission: () => Promise.resolve('denied') }));
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows the start panel but no level or readouts before Start', () => {
    render(<SensorsPage />);
    expect(screen.queryByRole('img', { name: 'Spirit level' })).toBeNull();
    expect(screen.queryByText('Magnetometer: not available in this browser.')).toBeNull();
    expect(screen.queryByText('Beta (front to back)')).toBeNull();
  });

  it('shows the spirit level once started', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.getByRole('img', { name: 'Spirit level' })).toBeInTheDocument();
  });

  it('gives each missing extra sensor its own not-supported line', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(screen.getByText('Ambient light (lux): not available in this browser.')).toBeInTheDocument();
    expect(screen.getByText('Magnetometer: not available in this browser.')).toBeInTheDocument();
  });

  it('still says no readings when the only event has every value null', async () => {
    vi.useFakeTimers();
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: null, beta: null, gamma: null }));
      window.dispatchEvent(
        Object.assign(new Event('devicemotion'), {
          acceleration: { x: null, y: null, z: null },
          accelerationIncludingGravity: { x: null, y: null, z: null },
          rotationRate: { alpha: null, beta: null, gamma: null },
          interval: 16,
        }),
      );
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/No readings yet/)).toBeInTheDocument();
  });

  it('adds no listeners when the page is left while the iPhone prompt is open', async () => {
    const allow = pendingPermission();
    const add = vi.spyOn(window, 'addEventListener');
    const { unmount } = render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    unmount();
    await allow();
    expect(sensorListenersAdded(add)).toBe(0);
  });

  it('adds no listeners when the tab is left (stop) while the iPhone prompt is open', async () => {
    const allow = pendingPermission();
    const add = vi.spyOn(window, 'addEventListener');
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await allow();
    expect(sensorListenersAdded(add)).toBe(0);
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });

  it('ignores a second tap on Start while the iPhone prompt is open', async () => {
    const allow = pendingPermission();
    const add = vi.spyOn(window, 'addEventListener');
    render(<SensorsPage />);
    const button = screen.getByRole('button', { name: 'Start' });
    await act(async () => fireEvent.click(button));
    expect(button).toBeDisabled();
    await act(async () => fireEvent.click(button));
    await allow();
    expect(sensorListenersAdded(add)).toBe(2);
  });

  it('shows an empty value, not NaN, for an extra sensor reading without a number', async () => {
    class FakeSensor extends EventTarget {
      start() {
        queueMicrotask(() => this.dispatchEvent(new Event('reading')));
      }
      stop() {}
    }
    vi.stubGlobal('AmbientLightSensor', FakeSensor);
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    await act(async () => {});
    expect(readoutOf('Ambient light (lux)')).toBe('–');
  });

  it('ends as no readings, never permission refused, on a desktop whose browser exposes requestPermission and denies it', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class extends Event {}, { requestPermission: () => Promise.resolve('denied') }));
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByText(/No readings yet/)).toBeInTheDocument();
  });

  it('shows no second unit on rows whose label already names it', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('devicemotion'), {
          acceleration: { x: 1, y: 2, z: 3 },
          accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 },
          rotationRate: { alpha: 1, beta: 2, gamma: 3 },
          interval: 16,
        }),
      );
    });
    expect(readoutOf('Acceleration x, y, z (m/s²)')).toBe('1, 2, 3');
    expect(readoutOf('Rotation rate alpha, beta, gamma (°/s)')).toBe('1, 2, 3');
    expect(readoutOf('Event interval (ms)')).toBe('16');
  });

  it('shows the iPhone compass heading in degrees and its point', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 0, beta: 1, gamma: 1, webkitCompassHeading: 92 }));
    });
    expect(readoutOf('Compass heading')).toBe('92° E');
  });

  it('turns the Android absolute alpha into a clockwise heading', async () => {
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { alpha: 270, absolute: true }));
    });
    expect(readoutOf('Compass heading')).toBe('90° E');
  });

  it('says the compass is not available where the device gives no heading', async () => {
    vi.useFakeTimers();
    render(<SensorsPage />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    act(() => {
      window.dispatchEvent(orientationEvent(10, -5));
      vi.advanceTimersByTime(2000);
    });
    expect(readoutOf('Compass heading')).toBe('Not available on this device');
  });
});

describe('BubbleLevel', () => {
  function bubble(beta: number, gamma: number) {
    const { container } = render(<BubbleLevel beta={beta} gamma={gamma} label="level" />);
    const circles = container.querySelectorAll('circle');
    const last = circles[circles.length - 1];
    return { x: Number(last?.getAttribute('cx')), y: Number(last?.getAttribute('cy')) };
  }

  it('moves the bubble to the raised side, like a spirit level', () => {
    expect(bubble(0, 20).x).toBeLessThan(80);
    expect(bubble(0, -20).x).toBeGreaterThan(80);
    expect(bubble(20, 0).y).toBeLessThan(80);
    expect(bubble(-20, 0).y).toBeGreaterThan(80);
  });

  it('centres the bubble when the device lies flat', () => {
    expect(bubble(0, 0)).toEqual({ x: 80, y: 80 });
  });

  it('fills the level with the inset surface colour the brand has', () => {
    const { container } = render(<BubbleLevel beta={0} gamma={0} label="level" />);
    expect(container.querySelector('circle')).toHaveClass('fill-surface-inset');
  });
});
