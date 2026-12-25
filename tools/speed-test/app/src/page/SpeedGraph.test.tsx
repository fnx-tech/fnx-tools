import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SpeedGraph, topSpeed } from './SpeedGraph';

const SAMPLES = [
  { seconds: 0, mbps: 10 },
  { seconds: 1, mbps: 50 },
  { seconds: 2, mbps: 40 },
];

function line(container: HTMLElement) {
  const points = container.querySelector('polyline')?.getAttribute('points') ?? '';
  return points.split(' ').map((point) => point.split(',').map(Number));
}

describe('SpeedGraph', () => {
  it('is hidden from screen readers', () => {
    const { container } = render(<SpeedGraph samples={SAMPLES} top={50} size="lg" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws a line for a series that has at least two samples', () => {
    const { container } = render(<SpeedGraph samples={SAMPLES} top={50} size="lg" />);
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
  });

  it('draws no line for a series with fewer than two samples, only its base', () => {
    const { container } = render(<SpeedGraph samples={SAMPLES.slice(0, 1)} top={50} size="sm" />);
    expect(container.querySelectorAll('polyline')).toHaveLength(0);
    expect(container.querySelectorAll('line')).toHaveLength(1);
  });

  it('spreads the samples across the whole width', () => {
    const { container } = render(<SpeedGraph samples={SAMPLES} top={50} size="lg" />);
    const points = line(container);
    expect(points[0]?.[0]).toBe(0);
    expect(points.at(-1)?.[0]).toBe(100);
  });

  it('scales to the top it is given, so the same speed sits lower against a higher top', () => {
    const atFifty = line(render(<SpeedGraph samples={SAMPLES} top={50} size="lg" />).container);
    const atHundred = line(render(<SpeedGraph samples={SAMPLES} top={100} size="lg" />).container);
    expect(atFifty[1]?.[1]).toBe(2);
    expect(atHundred[1]?.[1]).toBeGreaterThan(2);
  });
});

describe('topSpeed', () => {
  it('takes the highest speed across every list, and 0 for none', () => {
    expect(topSpeed(SAMPLES, [{ seconds: 0, mbps: 70 }])).toBe(70);
    expect(topSpeed([], [])).toBe(0);
  });
});
