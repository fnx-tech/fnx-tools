import { afterEach, describe, expect, it, vi } from 'vitest';
import { definition } from './definition';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'vibrate');
});

function run(): boolean {
  if (definition.tryNow === undefined) throw new Error('the vibration test has no tryNow');
  return definition.tryNow.run();
}

describe('vibration tryNow', () => {
  it('is labelled by a key the vibration words know', () => {
    expect(definition.tryNow?.labelKey).toBe('vibration.try');
    expect(definition.words('vibration.try')).toBe('Buzz now');
  });

  it('buzzes the three-short pattern and returns what vibrate returns', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    expect(run()).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([200, 100, 200, 100, 200]);
  });

  it('returns false when the browser refuses', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => false), configurable: true });
    expect(run()).toBe(false);
  });

  it('returns false when vibration is unsupported', () => {
    expect(run()).toBe(false);
  });

  it('stops the buzz with 0', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    definition.tryNow?.stop?.();
    expect(vibrate).toHaveBeenLastCalledWith(0);
  });
});
