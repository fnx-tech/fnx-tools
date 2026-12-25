import { afterEach, describe, expect, it } from 'vitest';
import { autoCheck } from './autoCheck';

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'onLine');
});

describe('network autoCheck', () => {
  it('works with "Online" when the browser is online', async () => {
    setOnline(true);
    expect(await autoCheck()).toEqual({ result: 'works', reading: 'Online' });
  });

  it('doesn\'t work with "Offline" when the browser is offline', async () => {
    setOnline(false);
    expect(await autoCheck()).toEqual({ result: 'does-not-work', reading: 'Offline' });
  });
});
