import { FenixAppProvider } from '@fenix/ui';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, type FakeOscillator, installFakeAudio } from './fakeAudio';
import { SpeakersPage } from './SpeakersPage';
import { CHIME_NOTES_HZ, FADE_OUT_SECONDS, SWEEP_FADE_SECONDS } from './tonePlayer';

function page() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <SpeakersPage />
    </FenixAppProvider>,
  );
}

const context = () => FakeAudioContext.made[0] as FakeAudioContext;

/** The page after its Start was pressed. */
function started() {
  const result = page();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  return result;
}

let undo: () => void = () => {};
beforeEach(() => {
  undo = installFakeAudio();
});
afterEach(() => {
  undo();
  document.documentElement.dir = '';
});

describe('SpeakersPage', () => {
  it('shows the start block with one Start, no tone buttons, and the settings', () => {
    page();
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1);
    expect(screen.getByText('Hear each speaker')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Left' })).toBeNull();
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
  });

  it('opens the tone buttons on Start with Left as the only filled button', () => {
    started();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    const filled = screen.getAllByRole('button').filter((button) => !button.className.includes('bg-transparent'));
    expect(filled.map((button) => button.textContent)).toEqual(['Left']);
  });

  it('stops the tone and returns to the start block on Stop', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Both' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('opens without making any sound', () => {
    page();
    expect(FakeAudioContext.made).toHaveLength(0);
  });

  it('plays Left on the physical left channel under right to left', () => {
    document.documentElement.dir = 'rtl';
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(context().panners.at(-1)?.pan.value).toBe(-1);
    expect(screen.getByRole('button', { name: 'Left' }).closest('[dir="ltr"]')).not.toBeNull();
  });

  it('plays Right at 1 and Both at 0, stopping the earlier tone', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Right' }));
    expect(context().panners.at(-1)?.pan.value).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Both' }));
    expect(context().panners.at(-1)?.pan.value).toBe(0);
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
  });

  it('stops the tone when its button is pressed again', () => {
    started();
    const left = screen.getByRole('button', { name: 'Left' });
    fireEvent.click(left);
    expect(left).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(left);
    expect(left).toHaveAttribute('aria-pressed', 'false');
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
  });

  it('says which side is playing while a tone plays, and nothing once it stops', () => {
    started();
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(status).toHaveTextContent('Playing: Left');
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(status).toHaveTextContent('');
  });

  it('sweeps from 20 Hz to 20 kHz over 10 seconds and stops on Stop sweep', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    const sweep = context().oscillators[0];
    expect(sweep?.frequency.setValueAtTime).toHaveBeenCalledWith(20, 0);
    expect(sweep?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(20000, 10);
    expect(screen.getByText('20').parentElement).toHaveTextContent('20 Hz');
    fireEvent.click(screen.getByRole('button', { name: 'Stop sweep' }));
    expect(sweep?.stop).toHaveBeenLastCalledWith(FADE_OUT_SECONDS);
  });

  it('clears the frequency after Stop sweep', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    expect(screen.getByText('20').parentElement).toHaveTextContent('20 Hz');
    fireEvent.click(screen.getByRole('button', { name: 'Stop sweep' }));
    expect(screen.queryByText('20')).not.toBeInTheDocument();
  });

  it('clears the frequency and the button when the sweep ends by itself', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    expect(screen.getByText('20').parentElement).toHaveTextContent('20 Hz');
    act(() => context().oscillators[0]?.onended?.());
    expect(screen.queryByText('20')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play sweep' })).toBeInTheDocument();
  });

  it('clears the frequency when the tab is hidden during the sweep', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.queryByText('20')).not.toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('wakes the audio context before a tone and before a sweep', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(context().resume).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    expect(context().resume).toHaveBeenCalledTimes(2);
  });

  it('still plays when the audio context cannot be woken', async () => {
    FakeAudioContext.resumeRejects = true;
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    await act(async () => {});
    expect(context().resume).toHaveBeenCalled();
    expect(context().oscillators[0]?.start).toHaveBeenCalled();
  });

  it('clears the frequency when a channel tone replaces the sweep', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(screen.queryByText('20')).not.toBeInTheDocument();
  });

  it('shows the refused panel when the microphone is refused after Show device names', async () => {
    const proto = FakeAudioContext.prototype as unknown as { setSinkId?: () => Promise<void> };
    proto.setSinkId = () => Promise.resolve();
    const getUserMedia = vi.fn(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const enumerateDevices = vi.fn(async () => [{ kind: 'audiooutput', deviceId: '', label: '' }]);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { enumerateDevices, getUserMedia, addEventListener: () => {}, removeEventListener: () => {} },
    });
    try {
      page();
      fireEvent.click(await screen.findByRole('button', { name: 'Show device names' }));
      expect(await screen.findByText('Permission refused')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    } finally {
      Reflect.deleteProperty(proto, 'setSinkId');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  it('starts the volume at 30%', () => {
    started();
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuenow', '30');
    fireEvent.click(screen.getByRole('button', { name: 'Both' }));
    expect(context().gains[0]?.gain.value).toBeCloseTo(0.3);
  });

  it('hides the output choice with a note when the browser cannot choose', () => {
    page();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText(/does not let a page choose/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show device names' })).toBeNull();
  });

  it('offers to show the device names when the browser can choose but has not named them', async () => {
    const proto = FakeAudioContext.prototype as unknown as { setSinkId?: () => Promise<void> };
    proto.setSinkId = () => Promise.resolve();
    let named = false;
    const stopTrack = vi.fn();
    const getUserMedia = vi.fn(async () => {
      named = true;
      return { getTracks: () => [{ stop: stopTrack }] };
    });
    const enumerateDevices = vi.fn(async () =>
      named ? [{ kind: 'audiooutput', deviceId: 'default', label: 'Desk speakers' }] : [{ kind: 'audiooutput', deviceId: '', label: '' }],
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { enumerateDevices, getUserMedia, addEventListener: () => {}, removeEventListener: () => {} },
    });
    try {
      page();
      expect(screen.queryByText(/does not let a page choose/)).toBeNull();
      fireEvent.click(await screen.findByRole('button', { name: 'Show device names' }));
      expect(await screen.findByRole('combobox')).toBeInTheDocument();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(stopTrack).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(proto, 'setSinkId');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  it('stops the oscillator and closes the context on leaving', () => {
    const { unmount } = started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    act(() => unmount());
    expect(context().oscillators[0]?.stop).toHaveBeenCalled();
    expect(context().close).toHaveBeenCalled();
  });

  it('puts Play sweep in a start-aligned row, not a centred column', () => {
    started();
    const row = screen.getByRole('button', { name: 'Play sweep' }).parentElement;
    expect(row).toHaveClass('flex', 'items-center');
    expect(row).not.toHaveClass('flex-col');
  });

  it('shows the not-supported panel without Web Audio', () => {
    undo();
    Reflect.deleteProperty(window, 'AudioContext');
    page();
    expect(screen.getByText('Not supported')).toBeInTheDocument();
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

/** The first oscillator of each chime note; the octave above it follows each one. */
const noteOscillators = () => context().oscillators.filter((_, index) => index % 2 === 0);
const startTime = (oscillator: FakeOscillator): number => oscillator.start.mock.calls[0]?.[0] ?? 0;

describe('SpeakersPage sounds', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays the three chime notes in order and repeats the pattern', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    const notes = noteOscillators();
    expect(notes.map((note) => note.frequency.value)).toEqual([...CHIME_NOTES_HZ, ...CHIME_NOTES_HZ, ...CHIME_NOTES_HZ]);
    const [first = 0, second, third, fourth] = notes.map(startTime);
    expect(second).toBeCloseTo(first + 0.28);
    expect(third).toBeCloseTo(first + 0.56);
    expect(fourth).toBeCloseTo(first + 1.6);
  });

  it('adds a quiet octave above each note', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    const [body, octave] = context().oscillators;
    expect(octave?.frequency.value).toBeCloseTo((body?.frequency.value ?? 0) * 2);
    expect(octave?.connect.mock.results[0]?.value).toMatchObject({ gain: { value: 0.2 } });
  });

  it('queues more patterns as the context clock moves on', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(noteOscillators()).toHaveLength(9);
    context().currentTime = 3;
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(noteOscillators().length).toBeGreaterThan(9);
  });

  it('shapes each note with a 10 ms attack and a decay to near silence, then zero', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    const envelope = context().gains.find((gain) => gain.gain.exponentialRampToValueAtTime.mock.calls.length > 0);
    const at = noteOscillators().map(startTime)[0] ?? 0;
    expect(envelope?.gain.setValueAtTime).toHaveBeenCalledWith(0, at);
    expect(envelope?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.75, at + 0.01);
    expect(envelope?.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.0001, expect.closeTo(at + 0.61));
    expect(envelope?.gain.setValueAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(at + 0.61));
  });

  it('sends the Left chime to the left side only', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(context().panners).toHaveLength(1);
    const [panner] = context().panners;
    expect(panner?.pan.value).toBe(-1);
    const envelopes = context().gains.filter((gain) => gain.gain.exponentialRampToValueAtTime.mock.calls.length > 0);
    expect(envelopes).toHaveLength(9);
    for (const envelope of envelopes) expect(envelope.connect).toHaveBeenCalledWith(panner);
  });

  it('cancels and disconnects everything scheduled on Stop, and leaves no timer', () => {
    const timersBefore = vi.getTimerCount();
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    expect(vi.getTimerCount()).toBeGreaterThan(timersBefore);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(vi.getTimerCount()).toBe(timersBefore);
    for (const oscillator of context().oscillators) expect(oscillator.disconnect).toHaveBeenCalled();
    expect(context().panners[0]?.disconnect).toHaveBeenCalled();
  });

  it('fades a note that is playing out over 40 ms and clears the page at once', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    context().currentTime = 0.4;
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    const notes = noteOscillators();
    expect(notes[0]?.stop).toHaveBeenLastCalledWith(expect.closeTo(0.4 + FADE_OUT_SECONDS));
    expect(notes[0]?.disconnect).not.toHaveBeenCalled();
    expect(notes[2]?.disconnect).toHaveBeenCalled();
    const fade = context().gains[3];
    expect(fade?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.closeTo(0.4 + FADE_OUT_SECONDS));
    expect(screen.getByRole('button', { name: 'Left' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('cancels the Left chime when Right is pressed', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Left' }));
    const leftOscillators = [...context().oscillators];
    fireEvent.click(screen.getByRole('button', { name: 'Right' }));
    for (const oscillator of leftOscillators) expect(oscillator.disconnect).toHaveBeenCalled();
    const rightOscillators = context().oscillators.slice(leftOscillators.length);
    expect(rightOscillators.length).toBeGreaterThan(0);
    for (const oscillator of rightOscillators) expect(oscillator.disconnect).not.toHaveBeenCalled();
    expect(context().panners[0]?.disconnect).toHaveBeenCalled();
    expect(context().panners[1]?.pan.value).toBe(1);
  });

  it('leaves no timer when the page is left during the chime', () => {
    const timersBefore = vi.getTimerCount();
    const { unmount } = started();
    fireEvent.click(screen.getByRole('button', { name: 'Both' }));
    act(() => unmount());
    expect(vi.getTimerCount()).toBe(timersBefore);
  });

  it('fades the sweep in over 30 ms and out over its last 30 ms', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    const fade = context().gains[3];
    expect(fade?.gain.setValueAtTime).toHaveBeenCalledWith(0, 0);
    expect(fade?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(1, SWEEP_FADE_SECONDS);
    expect(fade?.gain.setValueAtTime).toHaveBeenCalledWith(1, 10 - SWEEP_FADE_SECONDS);
    expect(fade?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 10);
  });

  it('fades the sweep out on Stop sweep and clears the reading at once', () => {
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Play sweep' }));
    const fade = context().gains[3];
    fireEvent.click(screen.getByRole('button', { name: 'Stop sweep' }));
    expect(fade?.gain.cancelScheduledValues).toHaveBeenCalled();
    expect(fade?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, FADE_OUT_SECONDS);
    expect(screen.queryByText('20')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play sweep' })).toBeInTheDocument();
  });
});
