import { afterEach, describe, expect, it, vi } from 'vitest';
import { autoCheck } from './autoCheck';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('screen-info autoCheck', () => {
  it('is Seen with the screen size', async () => {
    vi.spyOn(window.screen, 'width', 'get').mockReturnValue(1920);
    vi.spyOn(window.screen, 'height', 'get').mockReturnValue(1080);
    expect(await autoCheck()).toEqual({ result: 'seen', reading: '1920 × 1080' });
  });
});
