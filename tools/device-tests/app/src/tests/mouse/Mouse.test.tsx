import { FenixAppProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from '../../app/language/languageStore';
import { MousePage } from './MousePage';

function openPage() {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <MousePage />
    </FenixAppProvider>,
  );
  return screen.getByRole('application');
}

function clicksOf(button: string) {
  const [, clicks, doubleClicks] = within(screen.getByRole('row', { name: new RegExp(`^${button}`) })).getAllByRole('cell');
  return { clicks, doubleClicks };
}

beforeEach(() => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  resetLanguage();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

describe('MousePage', () => {
  it('listens at once, with no Start button, and Reset sits in the test card', () => {
    openPage();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(screen.getByText('Test area')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
  });

  it('draws the mouse body and idle buttons in surface colours the brand has', () => {
    openPage();
    const drawing = screen.getByTestId('mouse-drawing');
    expect(drawing.querySelector('path')).toHaveClass('fill-surface-inset');
    expect(screen.getByTestId('mouse-button-left')).toHaveClass('fill-surface');
  });

  it('lights the right button while held and counts one click', () => {
    const area = openPage();
    fireEvent.pointerDown(area, { button: 2, buttons: 2 });
    expect(screen.getByTestId('mouse-button-right')).toHaveAttribute('data-held', 'true');
    expect(screen.getByTestId('mouse-button-left')).toHaveAttribute('data-held', 'false');
    expect(clicksOf('Right').clicks).toHaveTextContent('1');
    fireEvent.pointerUp(area, { button: 2, buttons: 0 });
    expect(screen.getByTestId('mouse-button-right')).toHaveAttribute('data-held', 'false');
  });

  it('shows "down" for a wheel turned towards the user, with the delta', () => {
    const area = openPage();
    fireEvent.wheel(area, { deltaY: 100 });
    expect(screen.getByText('Last: down')).toBeInTheDocument();
    expect(screen.getByText('100 px')).toBeInTheDocument();
  });

  it('turns a wheel reported in lines into pixels', () => {
    const area = openPage();
    fireEvent.wheel(area, { deltaY: 3, deltaMode: 1 });
    expect(screen.getByText('48 px')).toBeInTheDocument();
  });

  it('turns a wheel reported in pages into pixels', () => {
    const area = openPage();
    fireEvent.wheel(area, { deltaY: 2, deltaMode: 2 });
    expect(screen.getByText('200 px')).toBeInTheDocument();
  });

  it('keeps the browser autoscroll from starting on a middle press in the test area', () => {
    const area = openPage();
    const middle = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 1 });
    area.dispatchEvent(middle);
    expect(middle.defaultPrevented).toBe(true);
  });

  it('leaves a left press in the test area alone', () => {
    const area = openPage();
    const left = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
    area.dispatchEvent(left);
    expect(left.defaultPrevented).toBe(false);
  });

  it('leaves a middle press outside the test area alone', () => {
    openPage();
    const outside = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 1 });
    document.body.dispatchEvent(outside);
    expect(outside.defaultPrevented).toBe(false);
  });

  it('shows each wheel direction', () => {
    const area = openPage();
    fireEvent.wheel(area, { deltaY: -3 });
    expect(screen.getByText('Last: up')).toBeInTheDocument();
    fireEvent.wheel(area, { deltaX: 5 });
    expect(screen.getByText('Last: right')).toBeInTheDocument();
    fireEvent.wheel(area, { deltaX: -5 });
    expect(screen.getByText('Last: left')).toBeInTheDocument();
  });

  it('blocks the context menu inside the test area', () => {
    const area = openPage();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    area.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('counts a quick second click of the same button as a double-click and shows the time between them', () => {
    vi.useFakeTimers();
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    fireEvent.pointerUp(area, { button: 0 });
    act(() => vi.advanceTimersByTime(180));
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    fireEvent.pointerUp(area, { button: 0 });
    const { clicks, doubleClicks: doubles } = clicksOf('Left');
    expect(clicks).toHaveTextContent('2');
    expect(doubles).toHaveTextContent('1');
    expect(screen.getByText('180').parentElement).toHaveTextContent('180 ms');
  });

  it('does not count two slow clicks as a double-click', () => {
    vi.useFakeTimers();
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    act(() => vi.advanceTimersByTime(800));
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    expect(clicksOf('Left').doubleClicks).toHaveTextContent('0');
  });

  it('counts a second button pressed while the first is held', () => {
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    fireEvent.pointerMove(area, { button: 4, buttons: 17 });
    expect(screen.getByTestId('mouse-button-forward')).toHaveAttribute('data-held', 'true');
    expect(clicksOf('Forward').clicks).toHaveTextContent('1');
  });

  it('clears everything on Reset', () => {
    const area = openPage();
    fireEvent.pointerDown(area, { button: 1, buttons: 4 });
    fireEvent.wheel(area, { deltaY: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(clicksOf('Middle').clicks).toHaveTextContent('0');
    expect(screen.getByTestId('mouse-button-middle')).toHaveAttribute('data-held', 'false');
    expect(screen.queryByText('Last: down')).toBeNull();
  });

  it('keeps the drawn mouse left to right in Arabic', () => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar');
    resetLanguage();
    openPage();
    expect(screen.getByTestId('mouse-drawing')).toHaveAttribute('dir', 'ltr');
  });

  it('names its three readings as headings inside the test card', () => {
    openPage();
    const names = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(names).toEqual(['Clicks per button', 'Wheel', 'Double-click speed']);
  });

  it('lets go of held buttons when the window loses focus', () => {
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    fireEvent.blur(window);
    expect(screen.getByTestId('mouse-button-left')).toHaveAttribute('data-held', 'false');
  });

  it('lets go of held buttons when the tab is hidden', () => {
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    try {
      fireEvent(document, new Event('visibilitychange'));
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
    expect(screen.getByTestId('mouse-button-left')).toHaveAttribute('data-held', 'false');
  });

  it('keeps only the double-click time left to right in Arabic, not its unit', () => {
    vi.useFakeTimers();
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar');
    resetLanguage();
    const area = openPage();
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    act(() => vi.advanceTimersByTime(180));
    fireEvent.pointerDown(area, { button: 0, buttons: 1 });
    const number = screen.getByText('180');
    expect(number).toHaveAttribute('dir', 'ltr');
    expect(number.parentElement).not.toHaveAttribute('dir');
    expect(number.parentElement).toHaveTextContent('180 ملي ثانية');
  });
});
