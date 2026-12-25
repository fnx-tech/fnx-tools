import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadOnStalePage } from './reloadOnStalePage';

const KEY = 'device-tests.stale-reload';

let stop: () => void = () => {};

function fail() {
  const event = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('reloadOnStalePage', () => {
  it('reloads once when a page file is gone, and stops the error from reaching the page', () => {
    const reload = vi.fn();
    stop = reloadOnStalePage(reload);
    expect(fail().defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload a second time within 10 seconds, and lets the error through', () => {
    const reload = vi.fn();
    stop = reloadOnStalePage(reload);
    fail();
    vi.setSystemTime(105_000);
    expect(fail().defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads again once 10 seconds have passed', () => {
    const reload = vi.fn();
    stop = reloadOnStalePage(reload);
    fail();
    vi.setSystemTime(110_001);
    fail();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('ignores a garbled stored time', () => {
    window.sessionStorage.setItem(KEY, 'soon');
    const reload = vi.fn();
    stop = reloadOnStalePage(reload);
    fail();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads when storage is blocked, so it cannot loop', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const reload = vi.fn();
    stop = reloadOnStalePage(reload);
    expect(fail().defaultPrevented).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('stops listening when told to', () => {
    const reload = vi.fn();
    reloadOnStalePage(reload)();
    fail();
    expect(reload).not.toHaveBeenCalled();
  });
});
