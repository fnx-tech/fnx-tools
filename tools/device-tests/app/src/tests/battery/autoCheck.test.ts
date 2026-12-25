import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoCheck } from './autoCheck';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'getBattery');
  vi.unstubAllGlobals();
});

describe('battery autoCheck', () => {
  it('works with the level', async () => {
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve({ level: 0.42 }), configurable: true });
    expect(await autoCheck()).toEqual({ result: 'works', reading: '42%' });
  });

  it('is seen, with the level, for a full charging reading with no times', async () => {
    const reading = { level: 1, charging: true, chargingTime: 0, dischargingTime: Number.POSITIVE_INFINITY };
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(reading), configurable: true });
    expect(await autoCheck()).toEqual({ result: 'seen', reading: '100%' });
  });

  it('is not supported when the browser has no battery', async () => {
    expect(await autoCheck()).toEqual({ result: 'not-supported' });
  });

  it('is not supported, with the https reason, on an insecure address', async () => {
    vi.stubGlobal('isSecureContext', false);
    const outcome = await autoCheck();
    expect(outcome.result).toBe('not-supported');
    expect(outcome.reading).toContain('https');
  });

  it("doesn't work when the browser refuses the battery", async () => {
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.reject(new Error('blocked')), configurable: true });
    expect(await autoCheck()).toEqual({ result: 'does-not-work' });
  });
});
