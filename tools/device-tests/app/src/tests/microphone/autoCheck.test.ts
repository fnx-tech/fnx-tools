import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoCheck } from './autoCheck';

function fakeTrack(readyState: string) {
  return { readyState, stop: vi.fn() };
}

function fakeMedia(answer: () => Promise<unknown>) {
  const getUserMedia = vi.fn(answer);
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  return getUserMedia;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'mediaDevices');
  vi.unstubAllGlobals();
});

describe('microphone autoCheck', () => {
  it('works when a live track arrives, and stops every track', async () => {
    const track = fakeTrack('live');
    const media = fakeMedia(async () => ({ getTracks: () => [track] }));
    vi.stubGlobal('AudioContext', class {});
    expect(await autoCheck()).toEqual({ result: 'works' });
    expect(media).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it("doesn't work when the track is not live", async () => {
    const track = fakeTrack('ended');
    fakeMedia(async () => ({ getTracks: () => [track] }));
    vi.stubGlobal('AudioContext', class {});
    expect(await autoCheck()).toEqual({ result: 'does-not-work' });
    expect(track.stop).toHaveBeenCalled();
  });

  it('is Permission refused when the visitor refuses', async () => {
    fakeMedia(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    vi.stubGlobal('AudioContext', class {});
    expect(await autoCheck()).toEqual({ result: 'permission-refused' });
  });

  it("doesn't work when there is no device", async () => {
    fakeMedia(() => Promise.reject(new DOMException('none', 'NotFoundError')));
    vi.stubGlobal('AudioContext', class {});
    expect(await autoCheck()).toEqual({ result: 'does-not-work' });
  });

  it('is not supported without media devices', async () => {
    expect(await autoCheck()).toEqual({ result: 'not-supported' });
  });
});
