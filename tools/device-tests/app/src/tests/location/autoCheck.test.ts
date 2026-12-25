import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoCheck } from './autoCheck';

function fakeLocation(answer: 'position' | number) {
  const getCurrentPosition = vi.fn((success: PositionCallback, failure: PositionErrorCallback) => {
    if (answer === 'position') success({ coords: { accuracy: 12.4 } } as GeolocationPosition);
    else failure({ code: answer } as GeolocationPositionError);
  });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
  return getCurrentPosition;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('location autoCheck', () => {
  it('works with the accuracy in metres, asking once', async () => {
    const ask = fakeLocation('position');
    expect(await autoCheck()).toEqual({ result: 'works', reading: '12 m' });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('is Permission refused when the visitor refuses', async () => {
    fakeLocation(1);
    expect(await autoCheck()).toEqual({ result: 'permission-refused' });
  });

  it("doesn't work on a timeout", async () => {
    fakeLocation(3);
    expect(await autoCheck()).toEqual({ result: 'does-not-work' });
  });

  it("doesn't work when no position can be found", async () => {
    fakeLocation(2);
    expect(await autoCheck()).toEqual({ result: 'does-not-work' });
  });

  it('is not supported without geolocation', async () => {
    Reflect.deleteProperty(navigator, 'geolocation');
    expect(await autoCheck()).toEqual({ result: 'not-supported' });
  });
});
