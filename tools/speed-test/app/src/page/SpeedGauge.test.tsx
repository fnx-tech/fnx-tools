import { describe, expect, it } from 'vitest';
import { renderPage } from './pageTestHelpers';
import { SpeedGauge } from './SpeedGauge';

function gauge() {
  const element = document.querySelector('[data-slot="speed-gauge"]');
  if (element === null) throw new Error('No gauge');
  return element;
}

function fill() {
  return gauge().querySelector('[data-slot="speed-gauge-fill"]');
}

describe('SpeedGauge', () => {
  it('shows the figure in its middle, named, with its unit under it', () => {
    renderPage(<SpeedGauge value={42.3} unit="mbps" label="Download" />);
    expect(gauge()).toHaveTextContent(/Download42.3Mbps$/);
  });

  it('is hidden from screen readers, drawing and words alike', () => {
    renderPage(<SpeedGauge value={42.3} unit="mbps" label="Download" />);
    expect(gauge().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(gauge().querySelector('svg + div, div + div')).toHaveAttribute('aria-hidden', 'true');
  });

  it('marks the dial from 0 to 1000 Mbps', () => {
    renderPage(<SpeedGauge value={null} unit="mbps" label="Download" />);
    expect(Array.from(gauge().querySelectorAll('text')).map((mark) => mark.textContent)).toEqual([
      '0',
      '1',
      '5',
      '10',
      '50',
      '100',
      '500',
      '1000',
    ]);
  });

  it('fills the arc to the speed on the dial scale', () => {
    renderPage(<SpeedGauge value={5} unit="mbps" label="Download" />);
    expect(Number(fill()?.getAttribute('stroke-dashoffset'))).toBeCloseTo(100 - (2 / 7) * 100);
  });

  it('shows a dash and an empty arc before the first reading', () => {
    renderPage(<SpeedGauge value={null} unit="mbps" label="Download" />);
    expect(gauge()).toHaveTextContent('Download—Mbps');
    expect(fill()).toHaveAttribute('stroke-dashoffset', '100');
    expect(fill()).toHaveClass('opacity-0');
  });

  it('shows a delay as a number in ms with the arc left empty', () => {
    renderPage(<SpeedGauge value={108} unit="ms" label="Delay" />);
    expect(gauge()).toHaveTextContent(/Delay108ms$/);
    expect(fill()).toHaveAttribute('stroke-dashoffset', '100');
  });

  it('jumps instead of sweeping when the visitor asks for reduced motion', () => {
    renderPage(<SpeedGauge value={5} unit="mbps" label="Download" />);
    expect(fill()).toHaveClass('motion-reduce:transition-none');
    expect(gauge().querySelector('[data-slot="speed-gauge-dot"]')).toHaveClass('motion-reduce:transition-none');
  });

  it('keeps the dial reading clockwise and its numbers left to right on an Arabic page', () => {
    renderPage(<SpeedGauge value={5} unit="mbps" label="التنزيل" />, 'ar');
    expect(gauge().querySelector('svg')).toHaveAttribute('direction', 'ltr');
    expect(gauge().querySelector('svg')).not.toHaveClass('rtl:-scale-x-100');
    expect(gauge().querySelector('[dir="ltr"][data-slot="text"]')).toHaveTextContent('5.0');
  });
});
