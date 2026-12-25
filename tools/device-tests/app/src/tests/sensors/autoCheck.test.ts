import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoCheck } from './autoCheck';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'userAgent');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stubEvents(withPermission = false, iPhone = withPermission) {
  if (iPhone)
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', configurable: true });
  vi.stubGlobal('DeviceOrientationEvent', class extends Event {});
  vi.stubGlobal(
    'DeviceMotionEvent',
    withPermission ? Object.assign(class extends Event {}, { requestPermission: vi.fn() }) : class extends Event {},
  );
}

describe('sensors autoCheck', () => {
  it('works when an orientation reading arrives', async () => {
    stubEvents();
    const outcome = autoCheck();
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 1, beta: 2, gamma: 3 }));
    expect(await outcome).toEqual({ result: 'works' });
  });

  it('works when a motion reading arrives', async () => {
    stubEvents();
    const outcome = autoCheck();
    window.dispatchEvent(Object.assign(new Event('devicemotion'), { acceleration: { x: 1, y: 0, z: 0 } }));
    expect(await outcome).toEqual({ result: 'works' });
  });

  it('ignores an event whose values are all empty and is not supported after 2 seconds', async () => {
    vi.useFakeTimers();
    stubEvents();
    const outcome = autoCheck();
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: null, beta: null, gamma: null }));
    await vi.advanceTimersByTimeAsync(2000);
    expect(await outcome).toEqual({ result: 'not-supported' });
  });

  it('is not supported when the events do not exist', async () => {
    Reflect.deleteProperty(window, 'DeviceOrientationEvent');
    Reflect.deleteProperty(window, 'DeviceMotionEvent');
    expect(await autoCheck()).toEqual({ result: 'not-supported' });
  });

  it('needs the visitor where permission must come from a press, and asks for none', async () => {
    stubEvents(true);
    expect(await autoCheck()).toEqual({ result: 'needs-you' });
    expect(
      (window as unknown as { DeviceMotionEvent: { requestPermission: () => void } }).DeviceMotionEvent.requestPermission,
    ).not.toHaveBeenCalled();
  });

  it('ends as not supported, not needs-you, on a desktop whose browser exposes requestPermission', async () => {
    vi.useFakeTimers();
    stubEvents(true, false);
    const outcome = autoCheck();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await outcome).toEqual({ result: 'not-supported' });
  });
});
