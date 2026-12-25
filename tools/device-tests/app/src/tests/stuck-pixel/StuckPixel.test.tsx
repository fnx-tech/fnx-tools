import { FenixAppProvider } from '@fenix/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StuckPixelPage } from './StuckPixelPage';

// jsdom has no ResizeObserver; the Fenix slider measures its handle with one.
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let fullscreenElement: Element | null = null;
const exitFullscreen = vi.fn(() => {
  fullscreenElement = null;
  return Promise.resolve();
});

function page() {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <StuckPixelPage />
    </FenixAppProvider>,
  );
}

function tickWarning() {
  fireEvent.click(screen.getByRole('checkbox', { name: /I understand/ }));
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  fullscreenElement = null;
  exitFullscreen.mockClear();
  Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreenElement, configurable: true });
  Object.defineProperty(document, 'exitFullscreen', { value: exitFullscreen, configurable: true });
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
    value(this: HTMLElement) {
      fullscreenElement = this;
      return Promise.resolve();
    },
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
});

describe('StuckPixelPage', () => {
  it('shows the seizure warning and keeps Start disabled until it is ticked', () => {
    page();
    expect(screen.getByText(/photosensitive epilepsy/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    tickWarning();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });

  it('shows the start card with the test mark, its title and one Start, and the settings card below', () => {
    page();
    const start = screen.getByRole('button', { name: 'Start' });
    expect(start.closest('[data-slot="card"]')).not.toBeNull();
    expect(screen.getByText('Flash colours over the stuck pixel')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    expect(screen.getByRole('radio', { name: /Flashing/ })).toBeChecked();
  });

  it('offers speed from 2 to 60 changes per second, 20 by default, and the suggested length', () => {
    page();
    const slider = screen.getByRole('slider', { name: /Speed/ });
    expect(slider).toHaveAttribute('aria-valuemin', '2');
    expect(slider).toHaveAttribute('aria-valuemax', '60');
    expect(slider).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText(/10 to 20 minutes/)).toBeInTheDocument();
  });

  it('cycles red, green, blue, white and black at the chosen speed', () => {
    vi.useFakeTimers();
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const flasher = screen.getByTestId('stuck-pixel-flasher');
    const seen = [flasher.dataset.colour];
    for (let i = 0; i < 5; i += 1) {
      act(() => vi.advanceTimersByTime(50));
      seen.push(flasher.dataset.colour);
    }
    expect(seen).toEqual(['red', 'green', 'blue', 'white', 'black', 'red']);
  });

  it('Stop after Start clears the flashing interval and leaves full screen', () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(window, 'clearInterval');
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(fullscreenElement).not.toBeNull();
    clearSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(clearSpy).toHaveBeenCalled();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('stuck-pixel-flasher')).toBeNull();
  });

  it('leaves full screen when it is granted after Stop', async () => {
    let grant: () => void = () => undefined;
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      value(this: HTMLElement) {
        return new Promise<void>((resolve) => {
          grant = () => {
            fullscreenElement = this;
            resolve();
          };
        });
      },
      configurable: true,
    });
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(exitFullscreen).not.toHaveBeenCalled();
    await act(async () => grant());
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreenElement).toBeNull();
  });

  it('puts the whole-screen controls on a Fenix card', () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('button', { name: 'Stop' }).closest('[data-slot="card"]')).not.toBeNull();
  });

  it('Escape stops the run', () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('stuck-pixel-flasher')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('stops when the browser leaves full screen by itself', () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fullscreenElement = null;
    fireEvent(document, new Event('fullscreenchange'));
    expect(screen.queryByTestId('stuck-pixel-flasher')).toBeNull();
  });

  it('shows the run time', () => {
    vi.useFakeTimers();
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => vi.advanceTimersByTime(65_000));
    expect(screen.getByText('1:05')).toBeInTheDocument();
  });

  it('keeps counting the run time while the colour changes every few milliseconds', () => {
    vi.useFakeTimers();
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByText('0:03')).toBeInTheDocument();
  });

  it('reads the run time from the start time, not from the number of ticks', () => {
    vi.useFakeTimers();
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => vi.setSystemTime(Date.now() + 10_000));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText('0:11')).toBeInTheDocument();
  });

  it('starts the run time from zero on a second run', () => {
    vi.useFakeTimers();
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => vi.advanceTimersByTime(5000));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getAllByText('0:00').length).toBeGreaterThan(0);
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByText('0:02')).toBeInTheDocument();
  });

  it('runs the whole-screen colour in a dialog when the browser refuses full screen', async () => {
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      value: () => Promise.reject(new Error('refused')),
      configurable: true,
    });
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    });
    expect(screen.getByTestId('stuck-pixel-flasher').closest('[role="dialog"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('does not use the dialog when full screen is granted', async () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    });
    expect(screen.getByTestId('stuck-pixel-flasher').closest('[role="dialog"]')).toBeNull();
  });

  it('ignores a refusal that arrives after the run was stopped', async () => {
    let refuse: (reason: Error) => void = () => undefined;
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      value: () =>
        new Promise<void>((_resolve, reject) => {
          refuse = reject;
        }),
      configurable: true,
    });
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await act(async () => refuse(new Error('refused')));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByTestId('stuck-pixel-flasher').closest('[role="dialog"]')).toBeNull();
  });

  it('keeps the screen awake while running and releases it on stop', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    try {
      page();
      tickWarning();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      });
      expect(request).toHaveBeenCalledWith('screen');
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      expect(release).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
  });

  it('stops and leaves full screen when the page is left', () => {
    const { unmount } = render(
      <FenixAppProvider brand="fenix" style="soft">
        <StuckPixelPage />
      </FenixAppProvider>,
    );
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    unmount();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('says before starting that whole screen is not possible without the Fullscreen API', () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
    page();
    expect(screen.queryByText(/cannot show the page on the whole screen/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Whole screen' }));
    expect(screen.getByText(/cannot show the page on the whole screen/)).toBeInTheDocument();
    expect(screen.getByText(/Add this page to the Home Screen/)).toBeInTheDocument();
  });

  it('asks for full screen on the colour element when Start is pressed', () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(fullscreenElement).toBe(screen.getByTestId('stuck-pixel-flasher'));
  });

  it('carries no Fenix overlay on the whole-screen colour', () => {
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: /Whole screen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const flasher = screen.getByTestId('stuck-pixel-flasher');
    expect(flasher.closest('[role="dialog"]')).toBeNull();
    expect(flasher.closest('[data-slot^="dialog"]')).toBeNull();
    expect(flasher.className).not.toMatch(/fixed|inset-0|border|shadow|backdrop/);
  });

  it('runs the whole-screen colour in a dialog when there is no Fullscreen API', () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
    page();
    tickWarning();
    fireEvent.click(screen.getByRole('radio', { name: 'Whole screen' }));
    expect(screen.getByText(/cannot show the page on the whole screen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByTestId('stuck-pixel-flasher').closest('[role="dialog"]')).not.toBeNull();
    expect(fullscreenElement).toBeNull();
  });

  it('does not count a press on the control card as a tap on the colour', () => {
    vi.useFakeTimers();
    page();
    fireEvent.click(screen.getByRole('radio', { name: /Solid colour/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Whole screen' }));
    tickWarning();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByTestId('stuck-pixel-flasher').dataset.colour).toBe('red');
  });

  it('leaves the notice out where full screen works', () => {
    page();
    fireEvent.click(screen.getByRole('radio', { name: 'Whole screen' }));
    expect(screen.queryByText(/cannot show the page on the whole screen/)).toBeNull();
  });

  describe('solid colour', () => {
    function startSolid(wholeScreen = false) {
      vi.useFakeTimers();
      page();
      fireEvent.click(screen.getByRole('radio', { name: /Solid colour/ }));
      if (wholeScreen) fireEvent.click(screen.getByRole('radio', { name: 'Whole screen' }));
      tickWarning();
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      return screen.getByTestId('stuck-pixel-flasher');
    }

    it('shows red and keeps it still while time passes, with no speed slider', () => {
      const flasher = startSolid();
      expect(screen.queryByRole('slider')).toBeNull();
      act(() => vi.advanceTimersByTime(2000));
      expect(flasher.dataset.colour).toBe('red');
    });

    it('steps through the five colours on a tap and wraps', () => {
      const flasher = startSolid(true);
      expect(flasher.dataset.colour).toBe('red');
      const seen = [] as (string | undefined)[];
      for (let i = 0; i < 5; i += 1) {
        fireEvent.pointerDown(screen.getByTestId('stuck-pixel-flasher'));
        seen.push(screen.getByTestId('stuck-pixel-flasher').dataset.colour);
      }
      expect(seen).toEqual(['green', 'blue', 'white', 'black', 'red']);
    });

    it('steps with the arrow keys in both directions', () => {
      const flasher = startSolid();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(flasher.dataset.colour).toBe('green');
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      fireEvent.keyDown(window, { key: 'ArrowUp' });
      expect(flasher.dataset.colour).toBe('black');
    });

    it('ends on Escape like the fixer', () => {
      startSolid();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByTestId('stuck-pixel-flasher')).toBeNull();
    });
  });
});
