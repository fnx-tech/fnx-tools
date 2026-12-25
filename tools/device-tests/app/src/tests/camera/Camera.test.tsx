import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraPage } from './CameraPage';
import { cameraWords } from './words';

interface FakeDevice {
  deviceId: string;
  kind: string;
  label: string;
}

function fakeTrack(deviceId: string, capabilities?: Record<string, unknown>) {
  const events = new EventTarget();
  return {
    kind: 'video',
    stop: vi.fn(),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    /** What the browser does when the camera is unplugged, taken by another app or its permission is withdrawn. */
    end: () => events.dispatchEvent(new Event('ended')),
    getSettings: () => ({ deviceId, width: 1280, height: 720, frameRate: 30 }),
    applyConstraints: vi.fn(() => Promise.resolve()),
    ...(capabilities ? { getCapabilities: () => capabilities } : {}),
  };
}

interface VideoAsk {
  video: { deviceId?: { exact: string } };
}

function fakeCamera(initial: FakeDevice[], answer: (ask: VideoAsk) => Promise<unknown>) {
  let list = initial;
  const target = new EventTarget();
  const getUserMedia = vi.fn(answer);
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      enumerateDevices: () => Promise.resolve(list),
      getUserMedia,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    },
    configurable: true,
  });
  return {
    getUserMedia,
    change(next: FakeDevice[]) {
      list = next;
      target.dispatchEvent(new Event('devicechange'));
    },
  };
}

function streamOf(track: ReturnType<typeof fakeTrack>) {
  return { getTracks: () => [track], getVideoTracks: () => [track] };
}

const DEVICES = [
  { deviceId: 'default', kind: 'videoinput', label: 'Built-in camera' },
  { deviceId: 'usb', kind: 'videoinput', label: 'USB camera' },
];

// jsdom defines these sizes itself, as 0; deleting them would leave the element without a size.
const VIDEO_SIZE_DEFAULTS = (['videoWidth', 'videoHeight'] as const).map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, name)] as const,
);

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback');
  Reflect.deleteProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback');
  for (const [name, descriptor] of VIDEO_SIZE_DEFAULTS) {
    if (descriptor) Object.defineProperty(HTMLVideoElement.prototype, name, descriptor);
    else Reflect.deleteProperty(HTMLVideoElement.prototype, name);
  }
});

/** Stands in for the browser's per-frame callback on every video element; `frame` shows one frame at `now`. */
function fakeVideoFrames() {
  let waiting: VideoFrameRequestCallback[] = [];
  Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
    value: (callback: VideoFrameRequestCallback) => waiting.push(callback),
    configurable: true,
  });
  Object.defineProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback', {
    value: () => {
      waiting = [];
    },
    configurable: true,
  });
  return {
    frame(now: number) {
      const due = waiting;
      waiting = [];
      // The page reads only the time; the frame metadata is not needed by the fake.
      for (const callback of due) callback(now, {} as VideoFrameCallbackMetadata);
    },
  };
}

/** Lets the page take a photo in jsdom: the video has a size, drawing does nothing, and each blob is handed over by `deliver`. */
function fakePhotoTaking() {
  const waiting: BlobCallback[] = [];
  for (const name of ['videoWidth', 'videoHeight']) {
    Object.defineProperty(HTMLVideoElement.prototype, name, { value: 640, configurable: true });
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    waiting.push(callback);
  });
  const createObjectURL = vi.fn(() => 'blob:photo');
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
  return {
    createObjectURL,
    revokeObjectURL,
    deliver: () =>
      act(() => {
        for (const callback of waiting.splice(0)) callback(new Blob(['photo']));
      }),
    undo() {
      vi.restoreAllMocks();
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    },
  };
}

describe('CameraPage', () => {
  it('says the camera is used by another app when it cannot be read', async () => {
    fakeCamera(DEVICES, () => Promise.reject(new DOMException('in use', 'NotReadableError')));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText(cameraWords('camera.busy'))).toBeInTheDocument();
  });

  it('shows the refused panel when permission is refused', async () => {
    fakeCamera(DEVICES, () => Promise.reject(new DOMException('no', 'NotAllowedError')));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says there is no camera when none is found', async () => {
    fakeCamera([], () => Promise.reject(new DOMException('none', 'NotFoundError')));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText(cameraWords('camera.none'))).toBeInTheDocument();
  });

  it('stops every track when the page is left', async () => {
    const track = fakeTrack('default');
    const camera = fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    const page = render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    expect(camera.getUserMedia).toHaveBeenCalledTimes(1);
    page.unmount();
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops every track on Stop', async () => {
    const track = fakeTrack('default');
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('shows the size and frame rate the camera gives', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('1280 × 720')).toBeInTheDocument();
    expect(screen.getByText('30').parentElement).toHaveTextContent(cameraWords('camera.rate', { fps: 30 }));
  });

  it('falls back to the default camera when the chosen one is removed', async () => {
    const tracks: ReturnType<typeof fakeTrack>[] = [];
    const camera = fakeCamera(DEVICES, (ask) => {
      const track = fakeTrack(ask.video.deviceId?.exact ?? 'default');
      tracks.push(track);
      return Promise.resolve(streamOf(track));
    });
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });

    fireEvent.click(await screen.findByRole('combobox', { name: cameraWords('camera.device') }));
    fireEvent.click(await screen.findByRole('option', { name: 'USB camera' }));
    await waitFor(() =>
      expect(camera.getUserMedia).toHaveBeenLastCalledWith(
        expect.objectContaining({ video: expect.objectContaining({ deviceId: { exact: 'usb' } }) }),
      ),
    );
    await waitFor(() => expect(tracks).toHaveLength(2));
    const usbTrack = tracks[1];

    await act(async () => camera.change(DEVICES.slice(0, 1)));
    await waitFor(() =>
      expect(camera.getUserMedia).toHaveBeenLastCalledWith(
        expect.objectContaining({ video: expect.objectContaining({ deviceId: { exact: 'default' } }) }),
      ),
    );
    expect(usbTrack?.stop).toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: cameraWords('camera.device') })).toHaveTextContent('Built-in camera');
  });

  it('hides the empty preview behind the start block until the camera runs, and after Stop', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    const { container } = render(<CameraPage />);
    const video = container.querySelector('video');
    expect(video).toHaveAttribute('hidden');
    expect(screen.getByText(cameraWords('camera.start.title'))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    expect(video).not.toHaveAttribute('hidden');
    expect(screen.queryByText(cameraWords('camera.start.title'))).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(video).toHaveAttribute('hidden');
    expect(screen.getByText(cameraWords('camera.start.title'))).toBeInTheDocument();
  });

  it('draws the start block as an empty panel with the camera mark', () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    const panel = screen.getByText(cameraWords('camera.start.title')).closest('[data-slot="empty"]');
    expect(panel).not.toBeNull();
    expect(panel?.querySelector('svg')).not.toBeNull();
  });

  it('shows one large primary Start and the settings before the camera runs', () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    const start = screen.getByRole('button', { name: 'Start' });
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1);
    expect(screen.getByText(cameraWords('camera.start.body'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: cameraWords('camera.photo.take') })).not.toBeInTheDocument();
    expect(start.closest('[data-slot="card"]')).not.toContainElement(screen.getByRole('switch', { name: cameraWords('camera.mirror') }));
    expect(screen.getByText(cameraWords('camera.setup.title'))).toBeInTheDocument();
  });

  it('names the picture size choices with a group legend', () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    const legend = screen.getByText(cameraWords('camera.resolution'), { selector: 'legend' });
    expect(legend.closest('fieldset')).toContainElement(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
  });

  it('keeps the default camera running when the picker is cleared', async () => {
    const camera = fakeCamera(DEVICES, (ask) => Promise.resolve(streamOf(fakeTrack(ask.video.deviceId?.exact ?? 'default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    fireEvent.click(await screen.findByRole('combobox', { name: cameraWords('camera.device') }));
    fireEvent.click(await screen.findByRole('option', { name: 'USB camera' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: cameraWords('camera.device') })).toHaveTextContent('USB camera'));

    await act(async () => fireEvent.click(screen.getByRole('button', { name: /USB camera/ })));
    await waitFor(() => expect(screen.getByRole('combobox', { name: cameraWords('camera.device') })).toHaveTextContent('Built-in camera'));
    expect(camera.getUserMedia.mock.calls.at(-1)?.[0].video.deviceId).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.queryByText(cameraWords('camera.none'))).not.toBeInTheDocument();
  });

  it('starts the camera once when the first device list has no ids yet', async () => {
    const unnamed = [{ deviceId: '', kind: 'videoinput', label: '' }];
    const camera = fakeCamera(unnamed, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    await act(async () => camera.change(DEVICES));
    await act(async () => {});
    expect(camera.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('does not restart when the track reports a camera the list never names', async () => {
    const camera = fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('unlisted'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    await act(async () => camera.change([...DEVICES]));
    await act(async () => {});
    expect(camera.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('restarts the camera with the picked picture size', async () => {
    const camera = fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    fireEvent.click(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
    await waitFor(() =>
      expect(camera.getUserMedia).toHaveBeenLastCalledWith(
        expect.objectContaining({ video: expect.objectContaining({ width: { ideal: 1280 } }) }),
      ),
    );
    expect(camera.getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('mirrors a webcam until the visitor turns mirroring off', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    const preview = screen.getByLabelText(cameraWords('camera.preview'));
    expect(preview).toHaveClass('-scale-x-100');
    fireEvent.click(screen.getByRole('switch', { name: cameraWords('camera.mirror') }));
    expect(preview).not.toHaveClass('-scale-x-100');
  });

  it('stops and says the camera stopped when its track ends mid-test', async () => {
    const track = fakeTrack('default');
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    act(() => track.end());
    expect(screen.getByText(cameraWords('camera.ended'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByText(cameraWords('camera.start.title'))).toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops a stream that arrives after the page is left', async () => {
    const track = fakeTrack('default');
    let answer: (stream: unknown) => void = () => {};
    fakeCamera(DEVICES, () => new Promise((resolve) => (answer = resolve)));
    const { unmount } = render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    unmount();
    await act(async () => answer(streamOf(track)));
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops an older stream that arrives after a newer request, and keeps the newer one', async () => {
    const late = fakeTrack('default');
    const newest = fakeTrack('default');
    let answerLate: (stream: unknown) => void = () => {};
    const camera = fakeCamera(DEVICES, () => Promise.reject(new Error('not used')));
    camera.getUserMedia
      .mockImplementationOnce(() => new Promise((resolve) => (answerLate = resolve)))
      .mockImplementationOnce(() => Promise.resolve(streamOf(newest)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
    await screen.findByText('1280 × 720');
    await act(async () => answerLate(streamOf(late)));
    expect(late.stop).toHaveBeenCalled();
    expect(newest.stop).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('stops every track when the tab is hidden', async () => {
    const track = fakeTrack('default');
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Stop' });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('keeps the frame rates left to right', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('1280 × 720');
    expect(screen.getByText('30').closest('bdi')).toHaveAttribute('dir', 'ltr');
  });

  it('measures the frame rate again after the camera restarts with another size', async () => {
    const video = fakeVideoFrames();
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('1280 × 720');
    const begin = performance.now();
    act(() => {
      for (let frame = 1; frame <= 28; frame += 1) video.frame(begin + frame * 40);
    });
    expect(screen.queryByText(cameraWords('camera.measuring'))).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
    await waitFor(() => expect(screen.getByText(cameraWords('camera.measuring'))).toBeInTheDocument());
  });

  it('shows an upright phone picture as 1080 × 1920 although the camera reports 1920 × 1080', async () => {
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { value: 1080, configurable: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { value: 1920, configurable: true });
    const track = fakeTrack('default');
    track.getSettings = () => ({ deviceId: 'default', width: 1920, height: 1080, frameRate: 30 });
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('1080 × 1920')).toBeInTheDocument();
    expect(screen.queryByText('1920 × 1080')).not.toBeInTheDocument();
  });

  it('updates the shown size when the phone is rotated', async () => {
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { value: 1080, configurable: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { value: 1920, configurable: true });
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    const { container } = render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('1080 × 1920');
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { value: 1920, configurable: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { value: 1080, configurable: true });
    act(() => {
      container.querySelector('video')?.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
  });

  it('shows the most the camera can do only where the browser gives the capabilities', async () => {
    const capable = fakeTrack('default', { width: { max: 3840 }, height: { max: 2160 }, frameRate: { max: 60 } });
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(capable)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('3840 × 2160')).toBeInTheDocument();
    expect(screen.getByText(cameraWords('camera.max-size'))).toBeInTheDocument();
    expect(screen.getByText(cameraWords('camera.max-rate'))).toBeInTheDocument();
    expect(screen.getByText('60').parentElement).toHaveTextContent(cameraWords('camera.rate', { fps: 60 }));
  });

  it('leaves the most-the-camera-can-do rows out without capabilities', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('1280 × 720');
    expect(screen.queryByText(cameraWords('camera.max-size'))).not.toBeInTheDocument();
    expect(screen.queryByText(cameraWords('camera.max-rate'))).not.toBeInTheDocument();
  });

  it('shows the torch switch only when the camera has a torch, and applies it', async () => {
    const track = fakeTrack('default', { torch: true });
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    expect(screen.queryByRole('switch', { name: cameraWords('camera.torch') })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('switch', { name: cameraWords('camera.torch') }));
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
  });

  it('shows no torch switch when the capabilities lack a torch', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default', { zoom: { min: 1, max: 4, step: 0.5 } }))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByRole('slider');
    expect(screen.queryByRole('switch', { name: cameraWords('camera.torch') })).not.toBeInTheDocument();
  });

  it('turns the torch off when the camera stops', async () => {
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default', { torch: true }))));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const torch = await screen.findByRole('switch', { name: cameraWords('camera.torch') });
    fireEvent.click(torch);
    expect(torch).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByRole('switch', { name: cameraWords('camera.torch') })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('switch', { name: cameraWords('camera.torch') })).not.toBeChecked();
  });

  it('gives the zoom slider the range and step from the capabilities, and applies the zoom', async () => {
    const track = fakeTrack('default', { zoom: { min: 1, max: 8, step: 0.5 } });
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const slider = await screen.findByRole('slider');
    expect(slider).toHaveAttribute('aria-valuemin', '1');
    expect(slider).toHaveAttribute('aria-valuemax', '8');
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 1.5 }] });
  });

  it('puts the torch switch back and shows a line when the camera refuses the torch', async () => {
    const track = fakeTrack('default', { torch: true });
    track.applyConstraints.mockImplementation(() => Promise.reject(new Error('refused')));
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const torch = await screen.findByRole('switch', { name: cameraWords('camera.torch') });
    fireEvent.click(torch);
    expect(await screen.findByText(cameraWords('camera.refused'))).toBeInTheDocument();
    expect(torch).not.toBeChecked();
  });

  it('puts the zoom slider back and shows a line when the camera refuses the zoom', async () => {
    const track = fakeTrack('default', { zoom: { min: 1, max: 8, step: 0.5 } });
    track.applyConstraints.mockImplementation(() => Promise.reject(new Error('refused')));
    fakeCamera(DEVICES, () => Promise.resolve(streamOf(track)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const slider = await screen.findByRole('slider');
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(await screen.findByText(cameraWords('camera.refused'))).toBeInTheDocument();
    expect(slider).toHaveAttribute('aria-valuenow', '1');
  });

  it('offers Cancel while the permission request is pending, and Cancel returns to Start and stops a late stream', async () => {
    const track = fakeTrack('default');
    let answer: (stream: unknown) => void = () => {};
    fakeCamera(DEVICES, () => new Promise((resolve) => (answer = resolve)));
    render(<CameraPage />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    await act(async () => answer(streamOf(track)));
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('does not show the old photo after Stop and Start', async () => {
    const photos = fakePhotoTaking();
    try {
      fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
      render(<CameraPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      fireEvent.click(await screen.findByRole('button', { name: cameraWords('camera.photo.take') }));
      photos.deliver();
      expect(screen.getByText(cameraWords('camera.photo.taken'))).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      await screen.findByRole('button', { name: cameraWords('camera.photo.take') });
      expect(screen.queryByText(cameraWords('camera.photo.taken'))).not.toBeInTheDocument();
      expect(photos.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
    } finally {
      photos.undo();
    }
  });

  it('ignores a photo that arrives after Stop', async () => {
    const photos = fakePhotoTaking();
    try {
      fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
      render(<CameraPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      fireEvent.click(await screen.findByRole('button', { name: cameraWords('camera.photo.take') }));
      fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
      photos.deliver();
      expect(photos.createObjectURL).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      await screen.findByRole('button', { name: cameraWords('camera.photo.take') });
      expect(screen.queryByText(cameraWords('camera.photo.taken'))).not.toBeInTheDocument();
    } finally {
      photos.undo();
    }
  });

  it('makes no photo address for a photo that arrives after the page is left', async () => {
    const photos = fakePhotoTaking();
    try {
      fakeCamera(DEVICES, () => Promise.resolve(streamOf(fakeTrack('default'))));
      const { unmount } = render(<CameraPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      fireEvent.click(await screen.findByRole('button', { name: cameraWords('camera.photo.take') }));
      unmount();
      photos.deliver();
      expect(photos.createObjectURL).not.toHaveBeenCalled();
    } finally {
      photos.undo();
    }
  });

  it('ignores a torch refusal that arrives after the camera restarted', async () => {
    let refuse: (error: Error) => void = () => {};
    const first = fakeTrack('default', { torch: true });
    first.applyConstraints.mockImplementation(() => new Promise<void>((_resolve, reject) => (refuse = reject)));
    const second = fakeTrack('default', { torch: true });
    const camera = fakeCamera(DEVICES, () => Promise.reject(new Error('not used')));
    camera.getUserMedia
      .mockImplementationOnce(() => Promise.resolve(streamOf(first)))
      .mockImplementationOnce(() => Promise.resolve(streamOf(second)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(await screen.findByRole('switch', { name: cameraWords('camera.torch') }));
    fireEvent.click(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalledTimes(2));
    await screen.findByRole('switch', { name: cameraWords('camera.torch') });
    await act(async () => refuse(new Error('refused')));
    expect(screen.queryByText(cameraWords('camera.refused'))).not.toBeInTheDocument();
  });

  it('ignores a zoom refusal that arrives after the camera restarted', async () => {
    let refuse: (error: Error) => void = () => {};
    const first = fakeTrack('default', { zoom: { min: 1, max: 8, step: 0.5 } });
    first.applyConstraints.mockImplementation(() => new Promise<void>((_resolve, reject) => (refuse = reject)));
    const second = fakeTrack('default', { zoom: { min: 1, max: 8, step: 0.5 } });
    const camera = fakeCamera(DEVICES, () => Promise.reject(new Error('not used')));
    camera.getUserMedia
      .mockImplementationOnce(() => Promise.resolve(streamOf(first)))
      .mockImplementationOnce(() => Promise.resolve(streamOf(second)));
    render(<CameraPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const slider = await screen.findByRole('slider');
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('radio', { name: cameraWords('camera.resolution.720p') }));
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalledTimes(2));
    await screen.findByRole('slider');
    await act(async () => refuse(new Error('refused')));
    expect(screen.queryByText(cameraWords('camera.refused'))).not.toBeInTheDocument();
  });
});
