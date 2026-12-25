import { afterEach, describe, expect, it } from 'vitest';
import { autoCheck } from './autoCheck';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'userAgent');
});

describe('device-info autoCheck', () => {
  it('is Seen with the browser and system', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      configurable: true,
    });
    expect(await autoCheck()).toEqual({ result: 'seen', reading: 'Chrome 120.0.0.0 · Windows 10 or 11' });
  });

  it('is Seen without a reading when nothing is recognised', async () => {
    Object.defineProperty(navigator, 'userAgent', { value: 'unknown', configurable: true });
    expect(await autoCheck()).toEqual({ result: 'seen' });
  });
});
