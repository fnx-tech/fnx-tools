import { describe, expect, it } from 'vitest';
import { formatMbps, formatMs, formatPercentFigure } from './formatSpeed';

describe('formatSpeed', () => {
  it('writes speed with one decimal under 100', () => {
    expect(formatMbps(93.44)).toBe('93.4');
    expect(formatMbps(5)).toBe('5.0');
  });

  it('writes speed with no decimal from 100 up', () => {
    expect(formatMbps(100)).toBe('100');
    expect(formatMbps(412.6)).toBe('413');
  });

  it('writes delay in whole milliseconds', () => {
    expect(formatMs(23.6)).toBe('24');
  });

  it('writes a percent with one decimal', () => {
    expect(formatPercentFigure(0.26)).toBe('0.3');
    expect(formatPercentFigure(3)).toBe('3.0');
  });
});
