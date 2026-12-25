import { MotionProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from '../../app/language/languageStore';
import { SoundWave } from '../../shared/SoundWave';
import { LevelMeter } from './LevelMeter';
import { MicrophonePage } from './MicrophonePage';
import { RecordPlayback } from './RecordPlayback';
import { microphoneWords } from './words';

interface FakeDevice {
  deviceId: string;
  kind: string;
  label: string;
}

function fakeTrack(deviceId: string) {
  const events = new EventTarget();
  return {
    kind: 'audio',
    stop: vi.fn(),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    /** What the browser does when the microphone is unplugged or its permission is withdrawn. */
    end: () => events.dispatchEvent(new Event('ended')),
    getSettings: () => ({
      deviceId,
      sampleRate: 48000,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
    }),
  };
}

type FakeTrack = ReturnType<typeof fakeTrack>;

let streams = 0;

function fakeStream(track: FakeTrack) {
  streams += 1;
  return { id: `stream-${streams}`, getTracks: () => [track], getAudioTracks: () => [track] };
}

/** An analyser whose every sample is `level()`, read when the sound is asked for. */
function fakeAnalyser(level: () => number) {
  const analyser = { fftSize: 32, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(level()) };
  return analyser as unknown as AnalyserNode;
}

const canvasContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');

/** Gives every canvas `context` (jsdom draws nothing and has none). */
function fakeCanvas(context: unknown) {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => context, configurable: true });
}

const closes = vi.fn(() => Promise.resolve());
const resumes = vi.fn(() => Promise.resolve());

class FakeAudioContext extends EventTarget {
  static made: FakeAudioContext[] = [];
  state = 'suspended';
  constructor() {
    super();
    FakeAudioContext.made.push(this);
  }
  createMediaStreamSource() {
    return { connect: () => {}, disconnect: () => {} };
  }
  createAnalyser() {
    return { fftSize: 2048, getFloatTimeDomainData: () => {}, disconnect: () => {} };
  }
  resume() {
    return resumes();
  }
  close() {
    return closes();
  }
}

function fakeMedia(initial: FakeDevice[], getUserMedia: (constraints: MediaStreamConstraints) => Promise<unknown>) {
  let list = initial;
  const target = new EventTarget();
  const media = {
    enumerateDevices: () => Promise.resolve(list),
    getUserMedia: vi.fn(getUserMedia),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  };
  Object.defineProperty(navigator, 'mediaDevices', { value: media, configurable: true });
  return {
    media,
    change(next: FakeDevice[]) {
      list = next;
      target.dispatchEvent(new Event('devicechange'));
    },
  };
}

const twoMicrophones: FakeDevice[] = [
  { deviceId: 'default', kind: 'audioinput', label: 'Default microphone' },
  { deviceId: 'usb', kind: 'audioinput', label: 'USB microphone' },
];

beforeEach(() => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  resetLanguage();
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext, configurable: true, writable: true });
  closes.mockClear();
  resumes.mockClear();
  FakeAudioContext.made = [];
  fakeCanvas(null);
});

afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(navigator, 'mediaDevices');
  Reflect.deleteProperty(window, 'AudioContext');
  if (canvasContext) Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', canvasContext);
  window.localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MicrophonePage', () => {
  it('opens on the microphone mark and one primary Start, inside the card the live view will fill', () => {
    fakeMedia(twoMicrophones, () => Promise.reject(new Error('not used')));
    render(<MicrophonePage />);
    const start = screen.getByRole('button', { name: 'Start' });
    const panel = start.closest('[data-slot="empty"]');
    expect(panel).not.toBeNull();
    expect(panel?.closest('[data-slot="card"]')).not.toBeNull();
    expect(panel?.querySelector('[data-slot="empty-icon"] svg')).not.toBeNull();
    expect(screen.getByText(microphoneWords('microphone.start.title'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  it('asks for nothing until Start is pressed', () => {
    const { media } = fakeMedia(twoMicrophones, () => Promise.reject(new Error('not used')));
    render(<MicrophonePage />);
    expect(media.getUserMedia).not.toHaveBeenCalled();
  });

  it('shows the refused panel when the permission is refused', async () => {
    fakeMedia(twoMicrophones, () => Promise.reject(new DOMException('no', 'NotAllowedError')));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Permission refused')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says no microphone was found when there is none', async () => {
    fakeMedia([], () => Promise.reject(new DOMException('none', 'NotFoundError')));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('No microphone found')).toBeInTheDocument();
  });

  it('shows the not supported panel when the browser has no microphone access', () => {
    render(<MicrophonePage />);
    expect(screen.getByText('Not supported')).toBeInTheDocument();
  });

  it('shows the not supported panel when the browser has no audio context', () => {
    fakeMedia(twoMicrophones, () => Promise.reject(new Error('not used')));
    Reflect.deleteProperty(window, 'AudioContext');
    render(<MicrophonePage />);
    expect(screen.getByText('Not supported')).toBeInTheDocument();
  });

  it('stops every track and closes the audio context when the page is left', async () => {
    const track = fakeTrack('default');
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(track)));
    const { unmount } = render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByText('48000')).toHaveAttribute('dir', 'ltr');
    unmount();
    expect(track.stop).toHaveBeenCalled();
    expect(closes).toHaveBeenCalled();
  });

  it('resumes the audio context it makes, so the level meter runs in Safari', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(resumes).toHaveBeenCalled();
  });

  it('keeps going when resuming the audio context is refused', async () => {
    resumes.mockImplementationOnce(() => Promise.reject(new Error('refused')));
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument();
    await act(async () => {});
    expect(resumes).toHaveBeenCalledTimes(1);
  });

  it('tries to resume again when the audio context changes state while it is not running', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    act(() => {
      FakeAudioContext.made[0]?.dispatchEvent(new Event('statechange'));
    });
    expect(resumes).toHaveBeenCalledTimes(2);
  });

  it('tries to resume again on the next tap while the audio context is not running', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    act(() => {
      document.dispatchEvent(new Event('pointerdown'));
    });
    expect(resumes).toHaveBeenCalledTimes(2);
  });

  it('does not resume again once the audio context is running', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    const context = FakeAudioContext.made[0];
    if (context) context.state = 'running';
    act(() => {
      context?.dispatchEvent(new Event('statechange'));
      document.dispatchEvent(new Event('pointerdown'));
    });
    expect(resumes).toHaveBeenCalledTimes(1);
  });

  it('stops listening for taps and state changes once the listening ends', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    act(() => {
      FakeAudioContext.made[0]?.dispatchEvent(new Event('statechange'));
      document.dispatchEvent(new Event('pointerdown'));
    });
    expect(resumes).toHaveBeenCalledTimes(1);
  });

  it('stops listening without an error when closing the audio context is refused', async () => {
    closes.mockImplementationOnce(() => Promise.reject(new Error('already closed')));
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    await act(async () => {});
    expect(closes).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('offers Cancel while the permission request is pending, and Cancel returns to Start and stops a late stream', async () => {
    const track = fakeTrack('default');
    let answer: (stream: unknown) => void = () => {};
    fakeMedia(twoMicrophones, () => new Promise((resolve) => (answer = resolve)));
    render(<MicrophonePage />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    await act(async () => answer(fakeStream(track)));
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('keeps the microphone picked while the first request was pending', async () => {
    let answer: (stream: unknown) => void = () => {};
    fakeMedia(twoMicrophones, () => new Promise((resolve) => (answer = resolve)));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('combobox', { name: 'Microphone' }));
    fireEvent.click(await screen.findByRole('option', { name: 'USB microphone' }));
    await act(async () => answer(fakeStream(fakeTrack('default'))));
    await screen.findByRole('button', { name: 'Stop' });
    expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('USB microphone');
  });

  it('adopts the microphone the browser gave when nothing was picked', async () => {
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('usb'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('USB microphone'));
  });

  it('stops every track when Stop is pressed', async () => {
    const track = fakeTrack('default');
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(track)));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(track.stop).toHaveBeenCalled();
    expect(closes).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('starts again without echo cancellation when its switch is turned off', async () => {
    const { media } = fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    fireEvent.click(screen.getByRole('switch', { name: 'Remove echo' }));
    await waitFor(() => expect(media.getUserMedia).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Stop' });
    const audio = media.getUserMedia.mock.calls[1]?.[0].audio as MediaTrackConstraints;
    expect(audio.echoCancellation).toBe(false);
    expect(audio.noiseSuppression).toBe(true);
  });

  it('asks for auto gain, starts again without it when its switch is turned off, and shows what was applied', async () => {
    const { media } = fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(fakeTrack('default'))));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    const requested = media.getUserMedia.mock.calls[0]?.[0] as MediaStreamConstraints;
    expect((requested.audio as MediaTrackConstraints).autoGainControl).toBe(true);
    expect(screen.getByText(microphoneWords('microphone.settings.gain'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Adjust the volume automatically' }));
    await waitFor(() => expect(media.getUserMedia).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Stop' });
    const audio = media.getUserMedia.mock.calls[1]?.[0].audio as MediaTrackConstraints;
    expect(audio.autoGainControl).toBe(false);
    expect(audio.echoCancellation).toBe(true);
    expect(audio.noiseSuppression).toBe(true);
  });

  it('selects the default microphone when the chosen one is removed', async () => {
    const devices = fakeMedia(twoMicrophones, (constraints) => {
      const audio = constraints.audio as MediaTrackConstraints;
      const id = (audio.deviceId as ConstrainDOMStringParameters | undefined)?.exact;
      return Promise.resolve(fakeStream(fakeTrack(typeof id === 'string' ? id : 'default')));
    });
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    const picker = await screen.findByRole('combobox', { name: 'Microphone' });
    fireEvent.click(picker);
    fireEvent.click(await screen.findByRole('option', { name: 'USB microphone' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('USB microphone'));

    await act(async () => devices.change([twoMicrophones[0] as FakeDevice]));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('Default microphone'));
    const last = devices.media.getUserMedia.mock.calls.at(-1)?.[0].audio as MediaTrackConstraints;
    expect(last.deviceId).toEqual({ exact: 'default' });
  });

  it('keeps listening on the default microphone when the picker is cleared', async () => {
    const devices = fakeMedia(twoMicrophones, (constraints) => {
      const audio = constraints.audio as MediaTrackConstraints;
      const id = (audio.deviceId as ConstrainDOMStringParameters | undefined)?.exact;
      return Promise.resolve(fakeStream(fakeTrack(typeof id === 'string' ? id : 'default')));
    });
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    fireEvent.click(await screen.findByRole('combobox', { name: 'Microphone' }));
    fireEvent.click(await screen.findByRole('option', { name: 'USB microphone' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('USB microphone'));

    await act(async () => fireEvent.click(screen.getByRole('button', { name: /USB microphone/ })));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Microphone' })).toHaveTextContent('Default microphone'));
    const last = devices.media.getUserMedia.mock.calls.at(-1)?.[0].audio as MediaTrackConstraints;
    expect(last.deviceId).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.queryByText('No microphone found')).not.toBeInTheDocument();
  });

  it('says the microphone stopped and offers Start when its track ends mid-test', async () => {
    const track = fakeTrack('default');
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(track)));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    act(() => track.end());
    expect(screen.getByText(microphoneWords('microphone.ended'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByText(microphoneWords('microphone.level'))).not.toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops a stream that arrives after the page is left', async () => {
    const track = fakeTrack('default');
    let answer: (stream: unknown) => void = () => {};
    fakeMedia(twoMicrophones, () => new Promise((resolve) => (answer = resolve)));
    const { unmount } = render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    unmount();
    await act(async () => answer(fakeStream(track)));
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops every track when the tab is hidden', async () => {
    const track = fakeTrack('default');
    fakeMedia(twoMicrophones, () => Promise.resolve(fakeStream(track)));
    render(<MicrophonePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});

describe('LevelMeter', () => {
  let next: FrameRequestCallback | null = null;
  const frame = (now: number) => act(() => (next as FrameRequestCallback | null)?.(now));

  beforeEach(() => {
    next = null;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      next = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  it('tells the visitor to speak or unmute after 3 seconds of silence, and only then', () => {
    render(<LevelMeter analyser={fakeAnalyser(() => 0)} />);
    frame(1000);
    frame(3900);
    expect(screen.getByRole('status')).toHaveTextContent('');
    frame(4100);
    expect(screen.getByRole('status')).toHaveTextContent('No sound heard yet.');
  });

  it('holds the loudest moment for a second', () => {
    let level = 0.5;
    render(<LevelMeter analyser={fakeAnalyser(() => level)} />);
    frame(1000);
    level = 0.1;
    frame(1500);
    expect(screen.getByText('50%').closest('bdi')).toHaveAttribute('dir', 'ltr');
    frame(2100);
    expect(screen.getByText('10%')).toBeInTheDocument();
  });

  it('warns that the sound clips while it reaches full scale, and clears the warning once it has been quieter for a while', () => {
    let level = 1;
    render(<LevelMeter analyser={fakeAnalyser(() => level)} />);
    frame(1000);
    expect(screen.getByText(microphoneWords('microphone.clipping'))).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(microphoneWords('microphone.clipping.advice'));
    level = 0.3;
    frame(2000);
    expect(screen.getByText(microphoneWords('microphone.clipping'))).toBeInTheDocument();
    frame(2600);
    expect(screen.queryByText(microphoneWords('microphone.clipping'))).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

describe('SoundWave', () => {
  const label = microphoneWords('microphone.wave');

  it('draws no moving wave under reduced motion, leaving the level meter to show the sound', () => {
    const getContext = vi.fn(() => null);
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: getContext, configurable: true });
    render(
      <MotionProvider motion="off">
        <SoundWave analyser={fakeAnalyser(() => 0.5)} label={label} />
      </MotionProvider>,
    );
    expect(screen.queryByRole('img', { name: label })).not.toBeInTheDocument();
    expect(getContext).not.toHaveBeenCalled();
  });

  it('draws the live wave on a canvas named for screen readers, and stops drawing while the tab is hidden', () => {
    const context = { clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: '' };
    fakeCanvas(context);
    const frames = vi.fn((_callback: FrameRequestCallback) => 7);
    const cancels = vi.fn();
    vi.stubGlobal('requestAnimationFrame', frames);
    vi.stubGlobal('cancelAnimationFrame', cancels);
    render(
      <MotionProvider motion="on">
        <SoundWave analyser={fakeAnalyser(() => 0.5)} label={label} />
      </MotionProvider>,
    );
    expect(screen.getByRole('img', { name: label }).tagName).toBe('CANVAS');
    const asked = frames.mock.calls.length;
    expect(asked).toBeGreaterThan(0);
    act(() => frames.mock.calls.at(-1)?.[0](performance.now() + 60));
    expect(context.fillRect).toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cancels).toHaveBeenCalled();
    expect(frames.mock.calls.length).toBe(asked + 1);
  });
});

/** A MediaRecorder that hands over one chunk and says it stopped as soon as it is stopped. */
class FakeRecorder {
  static made: FakeRecorder[] = [];
  static failConstruct = false;
  static failStart = false;
  state: RecordingState = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start = vi.fn(() => {
    if (FakeRecorder.failStart) throw new DOMException('cannot start', 'NotSupportedError');
    this.state = 'recording';
  });
  stop = vi.fn(() => {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['sound']) });
    this.onstop?.();
  });
  constructor() {
    if (FakeRecorder.failConstruct) throw new DOMException('cannot make', 'NotSupportedError');
    FakeRecorder.made.push(this);
  }
}

describe('RecordPlayback', () => {
  const plays = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    FakeRecorder.made = [];
    FakeRecorder.failConstruct = false;
    FakeRecorder.failStart = false;
    plays.mockClear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:take'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(plays);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  // Unmounted while the fakes are still in place: unmounting pauses the player and clears the timers.
  afterEach(cleanup);

  const renderRecorder = () =>
    render(<RecordPlayback stream={fakeStream(fakeTrack('default')) as unknown as MediaStream} analyser={fakeAnalyser(() => 0.4)} />);
  const recorder = () => FakeRecorder.made[0] as FakeRecorder;
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

  it('starts on Record and keeps recording until Stop recording is pressed, with no fixed length', () => {
    renderRecorder();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(recorder().start).toHaveBeenCalledTimes(1);
    wait(10_000);
    expect(recorder().stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    expect(recorder().stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Stop recording' })).not.toBeInTheDocument();
  });

  it('stops by itself after 60 seconds, and says so before', () => {
    renderRecorder();
    expect(screen.getByText(/Records up to/)).toHaveTextContent('Records up to 60 seconds.');
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    wait(59_999);
    expect(recorder().stop).not.toHaveBeenCalled();
    wait(1);
    expect(recorder().stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Play back' })).toBeInTheDocument();
    expect(screen.getByText('1:00').closest('bdi')).toHaveAttribute('dir', 'ltr');
  });

  it('shows the time recorded so far, left to right', () => {
    renderRecorder();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByText('0:00')).toBeInTheDocument();
    wait(12_300);
    expect(screen.getByText('0:12').closest('bdi')).toHaveAttribute('dir', 'ltr');
  });

  it('plays the recording back after Stop, draws it whole, and plays it again on Play back', () => {
    renderRecorder();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    wait(3000);
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    expect(plays).toHaveBeenCalledTimes(1);
    const wave = screen.getByRole('img', { name: microphoneWords('microphone.record.wave') });
    expect(wave.querySelectorAll('rect').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Play back' }));
    expect(plays).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Record again' })).toBeInTheDocument();
  });

  it('says recording is not available when the recorder cannot be made', () => {
    renderRecorder();
    FakeRecorder.failConstruct = true;
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByText(microphoneWords('microphone.record.unsupported'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record' })).toBeInTheDocument();
  });

  it('says recording is not available when the recorder cannot start', () => {
    renderRecorder();
    FakeRecorder.failStart = true;
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByText(microphoneWords('microphone.record.unsupported'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop recording' })).not.toBeInTheDocument();
  });

  it('keeps the previous take when the next recorder cannot start', () => {
    renderRecorder();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    FakeRecorder.failStart = true;
    fireEvent.click(screen.getByRole('button', { name: 'Record again' }));
    expect(screen.getByText(microphoneWords('microphone.record.unsupported'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play back' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: microphoneWords('microphone.record.wave') })).toBeInTheDocument();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('tells the visitor to press Play when the browser refuses to play the clip by itself', async () => {
    plays.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'));
    renderRecorder();
    expect(screen.queryByText(microphoneWords('microphone.record.press-play'))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    await settle();
    expect(screen.getByText(microphoneWords('microphone.record.press-play'))).toBeInTheDocument();
  });

  it('drops the press-Play line once Play back plays', async () => {
    plays.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'));
    renderRecorder();
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    await settle();
    expect(screen.getByText(microphoneWords('microphone.record.press-play'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play back' }));
    expect(screen.queryByText(microphoneWords('microphone.record.press-play'))).not.toBeInTheDocument();
  });

  it('says recording is not available, as one muted line, when the browser has no MediaRecorder', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    renderRecorder();
    const line = screen.getByText(microphoneWords('microphone.record.unsupported'));
    expect(line.closest('[data-slot="empty"]')).toHaveAttribute('data-look', 'line');
  });
});
