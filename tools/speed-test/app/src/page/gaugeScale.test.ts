import { describe, expect, it } from 'vitest';
import { dialPosition, GAUGE_MARKS } from './gaugeScale';

const STEP = 1 / (GAUGE_MARKS.length - 1);

describe('dialPosition', () => {
  it('puts each mark the same angle apart, from 0 to 1000 Mbps', () => {
    GAUGE_MARKS.forEach((mark, index) => {
      expect(dialPosition(mark)).toBeCloseTo(index * STEP);
    });
  });

  it('goes straight between two marks', () => {
    expect(dialPosition(3)).toBeCloseTo(1.5 * STEP);
    expect(dialPosition(750)).toBeCloseTo(6.5 * STEP);
  });

  it('keeps a slow line well clear of the start', () => {
    expect(dialPosition(2)).toBeGreaterThan(0.15);
  });

  it('stays at the end past the last mark, and at the start for zero or less', () => {
    expect(dialPosition(5000)).toBe(1);
    expect(dialPosition(0)).toBe(0);
    expect(dialPosition(-1)).toBe(0);
    expect(dialPosition(Number.NaN)).toBe(0);
  });
});
