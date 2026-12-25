import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TouchPage } from './TouchPage';

function readoutValue(label: string): string {
  const row = screen.getByText(label).closest('[data-readout]');
  if (!(row instanceof HTMLElement)) throw new Error(`no readout for ${label}`);
  return within(row).getByTestId('value').textContent ?? '';
}

describe('TouchPage', () => {
  it('lists its readings as list items', () => {
    render(<TouchPage />);
    const [fingers] = screen.getAllByRole('list');
    if (!fingers) throw new Error('no readings list');
    const names = within(fingers)
      .getAllByRole('listitem')
      .map((row) => row.textContent);
    expect(names).toHaveLength(3);
    expect(names[0]).toContain('Fingers down now');
  });

  it('counts fingers down now and the most seen at once', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    for (const pointerId of [1, 2, 3]) {
      fireEvent.pointerDown(area, { pointerId, pointerType: 'touch', clientX: 10 * pointerId, clientY: 10 });
    }
    expect(readoutValue('Fingers down now')).toBe('3');
    expect(readoutValue('Most at once')).toBe('3');

    fireEvent.pointerUp(area, { pointerId: 2, pointerType: 'touch' });
    expect(readoutValue('Fingers down now')).toBe('2');
    expect(readoutValue('Most at once')).toBe('3');
  });

  it('labels mouse input as mouse and shows pen pressure', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 7, pointerType: 'mouse', clientX: 5, clientY: 5 });
    expect(readoutValue('Input')).toBe('Mouse (for testing on a computer)');
    fireEvent.pointerUp(area, { pointerId: 7, pointerType: 'mouse' });
    fireEvent.pointerDown(area, { pointerId: 8, pointerType: 'pen', pressure: 0.5, clientX: 5, clientY: 5 });
    expect(readoutValue('Pen pressure')).toBe('50%');
  });

  it('lights touched cells in grid mode and clears them', () => {
    render(<TouchPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'Grid mode' }));
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    expect(readoutValue('Cells touched')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(readoutValue('Cells touched')).toBe('0');
    expect(readoutValue('Most at once')).toBe('0');
  });

  it('reads numbers left to right and keeps the input name in the page direction', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 8, pointerType: 'pen', pressure: 0.42, clientX: 5, clientY: 5 });
    const readoutElement = (label: string) => {
      const row = screen.getByText(label).closest('[data-readout]');
      if (!(row instanceof HTMLElement)) throw new Error(`no readout for ${label}`);
      return within(row).getByTestId('value');
    };
    expect(readoutElement('Pen pressure')).toHaveAttribute('dir', 'ltr');
    expect(readoutElement('Fingers down now')).toHaveAttribute('dir', 'ltr');
    expect(readoutElement('Most at once')).toHaveAttribute('dir', 'ltr');
    expect(readoutElement('Input')).not.toHaveAttribute('dir');
  });

  it('leaves a dot where a single tap lifted', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 30 });
    fireEvent.pointerUp(area, { pointerId: 1, pointerType: 'touch' });
    expect(container.querySelectorAll('circle[data-tap]')).toHaveLength(1);
  });

  it('paints trails, rings and grid cells as rgb() of the brand palette', () => {
    const { container } = render(<TouchPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'Grid mode' }));
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerMove(area, { pointerId: 1, pointerType: 'touch', clientX: 15, clientY: 15 });
    const paletteColour = /^rgb\(var\(--palette-[a-z]+\)\)$/;
    expect(container.querySelector('polyline')?.getAttribute('stroke')).toMatch(paletteColour);
    expect(container.querySelector('circle[r="24"]')?.getAttribute('stroke')).toMatch(paletteColour);
    expect(container.querySelector('rect')).toHaveAttribute('fill', 'rgb(var(--palette-orange))');
  });

  it('draws the grid lines only in grid mode', () => {
    const { container } = render(<TouchPage />);
    expect(container.querySelector('[data-grid-lines]')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Grid mode' }));
    const lines = container.querySelector('[data-grid-lines]');
    expect(lines).toHaveClass('stroke-text-muted');
    expect(lines?.querySelectorAll('line')).toHaveLength(7 + 11);
  });

  it('hints at what to do until the first contact, and again after Clear', () => {
    const { container } = render(<TouchPage />);
    expect(screen.getByText('Touch or draw here')).toBeInTheDocument();
    expect(container.querySelector('[data-hint]')).toHaveClass('pointer-events-none');
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 5 });
    expect(screen.queryByText('Touch or draw here')).not.toBeInTheDocument();
    fireEvent.pointerUp(area, { pointerId: 1, pointerType: 'touch' });
    expect(screen.queryByText('Touch or draw here')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('Touch or draw here')).toBeInTheDocument();
  });

  it('puts the Grid mode switch beside Clear in the card header, not in a settings card', () => {
    render(<TouchPage />);
    const header = screen.getByRole('button', { name: 'Clear' }).parentElement;
    expect(header).toContainElement(screen.getByRole('switch', { name: 'Grid mode' }));
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();
  });

  it('hides the trail drawing from assistive technology', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    for (const drawing of area.querySelectorAll('svg')) expect(drawing).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws the touch area on the inset surface colour the brand has', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    expect(area.querySelector('svg')).toHaveClass('bg-surface-inset');
  });

  it('keeps the drawing area short enough on a phone to leave the page scrollable', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    expect(area.className).toContain('h-[45dvh]');
    expect(area.className).toContain('sm:h-[60dvh]');
  });

  it('offers full screen only where the browser can do it', () => {
    const { unmount } = render(<TouchPage />);
    const supported = 'requestFullscreen' in document.documentElement;
    expect(screen.queryByRole('button', { name: 'Full screen' }) !== null).toBe(supported);
    unmount();
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'requestFullscreen');
    Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: () => Promise.resolve() });
    try {
      render(<TouchPage />);
      expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument();
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'requestFullscreen', original);
      else Reflect.deleteProperty(Element.prototype, 'requestFullscreen');
    }
  });

  it('does not announce the readouts that change on every move', () => {
    render(<TouchPage />);
    const row = screen.getByText('Fingers down now').closest('[data-readout]');
    expect(row?.closest('[aria-live]')).toBeNull();
  });

  it('draws the full-screen frame as a Fenix card without remounting the drawing area', () => {
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreenElement, configurable: true });
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'requestFullscreen');
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      configurable: true,
      value(this: Element) {
        fullscreenElement = this;
        return Promise.resolve();
      },
    });
    try {
      render(<TouchPage />);
      const area = screen.getByRole('application', { name: 'Drawing area' });
      fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
      fireEvent(document, new Event('fullscreenchange'));
      expect(screen.getByRole('application', { name: 'Drawing area' })).toBe(area);
      expect(fullscreenElement).toBe(area.parentElement);
      expect(area.parentElement).toHaveAttribute('data-slot', 'card');
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'requestFullscreen', original);
      else Reflect.deleteProperty(Element.prototype, 'requestFullscreen');
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });

  it('draws and counts every coalesced point of a fast swipe in grid mode', () => {
    const { container } = render(<TouchPage />);
    fireEvent.click(screen.getByRole('switch', { name: 'Grid mode' }));
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    const move = createEvent.pointerMove(area, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 0 });
    Object.assign(move, {
      getCoalescedEvents: () => [
        { clientX: 30, clientY: 0 },
        { clientX: 60, clientY: 0 },
        { clientX: 100, clientY: 0 },
      ],
    });
    fireEvent(area, move);
    expect(container.querySelector('polyline')?.getAttribute('points')?.split(' ')).toHaveLength(4);
  });

  it('draws the one point of a move when the browser has no coalesced events', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    fireEvent.pointerMove(area, { pointerId: 1, pointerType: 'touch', clientX: 50, clientY: 0 });
    expect(container.querySelector('polyline')?.getAttribute('points')?.split(' ')).toHaveLength(2);
  });

  /** jsdom measures every box as 0 × 0; a 200 × 100 box makes pixels and fractions differ. */
  function sizeArea(area: HTMLElement) {
    area.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
  }

  it('stores trail and dot positions as fractions of the area, so they follow it when it resizes', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    sizeArea(area);
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 50 });
    fireEvent.pointerUp(area, { pointerId: 1, pointerType: 'touch' });
    expect(container.querySelector('circle[data-tap]')).toHaveAttribute('cx', '50%');
    expect(container.querySelector('circle[data-tap]')).toHaveAttribute('cy', '50%');
    fireEvent.pointerDown(area, { pointerId: 2, pointerType: 'touch', clientX: 0, clientY: 0 });
    fireEvent.pointerMove(area, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 });
    expect(container.querySelector('polyline')).toHaveAttribute('points', '0,0 1,1');
  });

  it('keeps only the latest 2000 points of one trail', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    const move = createEvent.pointerMove(area, { pointerId: 1, pointerType: 'touch', clientX: 1, clientY: 0 });
    Object.assign(move, { getCoalescedEvents: () => Array.from({ length: 2500 }, (_, index) => ({ clientX: index, clientY: 0 })) });
    fireEvent(area, move);
    const drawn = container.querySelector('polyline')?.getAttribute('points')?.split(' ') ?? [];
    expect(drawn).toHaveLength(2000);
    expect(drawn.at(-1)).toBe('2499,0');
  });

  it('keeps only the latest 60 finished trails', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    for (let pointerId = 1; pointerId <= 61; pointerId += 1) {
      fireEvent.pointerDown(area, { pointerId, pointerType: 'touch', clientX: pointerId, clientY: 0 });
      fireEvent.pointerUp(area, { pointerId, pointerType: 'touch' });
    }
    expect(container.querySelectorAll('circle[data-tap]')).toHaveLength(60);
  });

  it('keeps the strokes of fingers still down when the tab is hidden', () => {
    const { container } = render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerMove(area, { pointerId: 1, pointerType: 'touch', clientX: 25, clientY: 5 });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
    expect(readoutValue('Fingers down now')).toBe('0');
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
  });

  it('blocks the context menu inside the drawing area', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    const menu = createEvent.contextMenu(area);
    fireEvent(area, menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('ends a finger when the browser takes its pointer capture away', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'mouse', clientX: 5, clientY: 5 });
    expect(readoutValue('Fingers down now')).toBe('1');
    fireEvent.lostPointerCapture(area, { pointerId: 1 });
    expect(readoutValue('Fingers down now')).toBe('0');
  });

  it('ends a finger on pointercancel', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerCancel(area, { pointerId: 1, pointerType: 'touch' });
    expect(readoutValue('Fingers down now')).toBe('0');
  });

  it('shows the most fingers as N of the device maximum', () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 10, configurable: true });
    try {
      render(<TouchPage />);
      const area = screen.getByRole('application', { name: 'Drawing area' });
      for (const pointerId of [1, 2]) fireEvent.pointerDown(area, { pointerId, pointerType: 'touch', clientX: 5, clientY: 5 });
      expect(readoutValue('Most at once')).toBe('2 of 10');
    } finally {
      Reflect.deleteProperty(navigator, 'maxTouchPoints');
    }
  });

  it('shows the contact size of each finger where the browser gives one, and none where it says 1 x 1', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    fireEvent.pointerDown(area, { pointerId: 1, pointerType: 'touch', width: 12, height: 14, clientX: 5, clientY: 5 });
    fireEvent.pointerDown(area, { pointerId: 2, pointerType: 'touch', width: 10, height: 10, clientX: 9, clientY: 5 });
    expect(readoutValue('Contact size per finger')).toBe('12 × 14 px, 10 × 10 px');
    fireEvent.pointerUp(area, { pointerId: 1, pointerType: 'touch' });
    fireEvent.pointerUp(area, { pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerDown(area, { pointerId: 3, pointerType: 'mouse', width: 1, height: 1, clientX: 5, clientY: 5 });
    expect(screen.queryByText('Contact size per finger')).toBeNull();
  });

  it('shows pen pressure, tilt, twist and the eraser only while a pen is in use', () => {
    render(<TouchPage />);
    const area = screen.getByRole('application', { name: 'Drawing area' });
    expect(screen.queryByText('Pen tilt')).toBeNull();
    fireEvent.pointerDown(area, {
      pointerId: 8,
      pointerType: 'pen',
      pressure: 0.5,
      tiltX: 30,
      tiltY: -10,
      twist: 90,
      buttons: 33,
      clientX: 5,
      clientY: 5,
    });
    expect(readoutValue('Pen tilt')).toBe('X 30°, Y -10°');
    expect(readoutValue('Pen twist')).toBe('90°');
    expect(readoutValue('Pen button')).toBe('Eraser');
    fireEvent.pointerUp(area, { pointerId: 8, pointerType: 'pen' });
    fireEvent.pointerDown(area, { pointerId: 9, pointerType: 'touch', clientX: 5, clientY: 5 });
    expect(screen.queryByText('Pen tilt')).toBeNull();
  });

  it('says the browser keeps some screen edges', () => {
    render(<TouchPage />);
    expect(screen.getByText(/keeps some screen edges for its own bars/)).toBeInTheDocument();
  });
});
