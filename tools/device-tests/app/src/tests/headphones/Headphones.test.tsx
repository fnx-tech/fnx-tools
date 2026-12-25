import { FenixAppProvider } from '@fenix/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, installFakeAudio } from '../speakers/fakeAudio';
import { FADE_OUT_SECONDS, HUM_FADE_SECONDS } from '../speakers/tonePlayer';
import { HeadphonesPage } from './HeadphonesPage';

function page() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <HeadphonesPage />
    </FenixAppProvider>,
  );
}

/** The page after its Start was pressed. */
function started() {
  const result = page();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  return result;
}

const context = () => FakeAudioContext.made[0] as FakeAudioContext;
const gainValues = () => context().gains.map((gain) => gain.gain.value);

let undo: () => void = () => {};
beforeEach(() => {
  undo = installFakeAudio();
});
afterEach(() => undo());

describe('HeadphonesPage', () => {
  it('shows the start block with one Start, no tone buttons, and the settings', () => {
    page();
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1);
    expect(screen.getByText('Check each ear')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Left' })).toBeNull();
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
  });

  it('opens the tone buttons on Start with Left as the only filled button', () => {
    started();
    const filled = screen.getAllByRole('button').filter((button) => !button.className.includes('bg-transparent'));
    expect(filled.map((button) => button.textContent)).toEqual(['Left']);
  });

  it('keeps only the playing phase button filled', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
    const filled = screen.getAllByRole('button').filter((button) => !button.className.includes('bg-transparent'));
    expect(filled.map((button) => button.textContent)).toEqual(['In phase']);
  });

  it('stops the sound and returns to the start block on Stop', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('plays Left on the physical left channel', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(context().panners.at(-1)?.pan.value).toBe(-1);
  });

  it('plays both channels in phase first', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
    expect(gainValues()).not.toContain(-1);
  });

  it('inverts one channel in the second step, stopping the first', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
    fireEvent.click(screen.getByRole('button', { name: 'One side inverted' }));
    expect(gainValues()).toContain(-1);
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
  });

  it('wakes the audio context before a phase tone', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
    expect(context().resume).toHaveBeenCalledTimes(1);
  });

  it('starts the balance in the centre', () => {
    page();
    expect(screen.getByRole('slider', { name: 'Balance' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('keeps each balance number left to right inside the phrase', () => {
    const { container } = page();
    const numbers = [...container.querySelectorAll('bdi[dir="ltr"]')].map((element) => element.textContent);
    expect(numbers).toContain('100');
    expect(numbers.filter((text) => text === '100')).toHaveLength(2);
  });

  it('stops the sound and closes the context on leaving', () => {
    const { unmount } = started();
    fireEvent.click(screen.getByRole('button', { name: 'One side inverted' }));
    act(() => unmount());
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
    expect(context().close).toHaveBeenCalled();
  });

  describe('phase hum', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('plays a 150 Hz sine with a 300 Hz sine at 0.3 of its level', () => {
      started();
      fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
      const [low, high] = context().oscillators;
      expect(low?.frequency.value).toBe(150);
      expect(high?.frequency.value).toBe(300);
      expect(high?.connect.mock.results[0]?.value).toMatchObject({ gain: { value: 0.3 } });
    });

    it('sets the right side to 1 in phase and to -1 inverted', () => {
      started();
      fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
      expect(context().gains.at(-1)?.gain.value).toBe(1);
      fireEvent.click(screen.getByRole('button', { name: 'One side inverted' }));
      expect(context().gains.at(-1)?.gain.value).toBe(-1);
    });

    it('is steady: no repeating timer and no decaying notes', () => {
      const timersBefore = vi.getTimerCount();
      started();
      fireEvent.click(screen.getByRole('button', { name: 'One side inverted' }));
      expect(vi.getTimerCount()).toBe(timersBefore);
      expect(context().oscillators).toHaveLength(2);
      for (const gain of context().gains) expect(gain.gain.exponentialRampToValueAtTime).not.toHaveBeenCalled();
    });

    it('fades in over 50 ms and out over 40 ms on stop, clearing the page at once', () => {
      started();
      fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
      const fade = context().gains[3];
      expect(fade?.gain.setValueAtTime).toHaveBeenCalledWith(0, 0);
      expect(fade?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, HUM_FADE_SECONDS);
      fireEvent.click(screen.getByRole('button', { name: 'In phase' }));
      expect(fade?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, FADE_OUT_SECONDS);
      expect(context().oscillators[0]?.stop).toHaveBeenLastCalledWith(FADE_OUT_SECONDS);
      expect(screen.getByRole('button', { name: 'In phase' })).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('silent mode note', () => {
    const NOTE = 'On an iPhone or iPad, turn off silent mode: no sound plays while it is on.';
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

    afterEach(() => {
      vi.restoreAllMocks();
      Reflect.deleteProperty(navigator, 'maxTouchPoints');
    });

    it('shows on an iPhone', () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
      page();
      expect(screen.getByText(NOTE)).toBeInTheDocument();
    });

    it('shows on an iPad that reports itself as a Mac with touch points', () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC);
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
      page();
      expect(screen.getByText(NOTE)).toBeInTheDocument();
    });

    it('stays hidden on a desktop', () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC);
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
      page();
      expect(screen.queryByText(NOTE)).toBeNull();
    });
  });
});
