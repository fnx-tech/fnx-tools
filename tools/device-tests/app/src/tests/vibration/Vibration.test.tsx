import { FenixAppProvider } from '@fenix/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VibrationPage } from './VibrationPage';

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <VibrationPage />
    </FenixAppProvider>,
  );
}

/** The page after its Start was pressed. */
function started() {
  const result = renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  return result;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'vibrate');
  Reflect.deleteProperty(navigator, 'userAgent');
});

describe('VibrationPage', () => {
  it('shows the start block with one Start and no buzz buttons before the first press', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => true), configurable: true });
    renderPage();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByText('Feel your phone buzz')).toBeInTheDocument();
  });

  it('keeps one filled button at a time: the short buzz first, then the answer', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => true), configurable: true });
    started();
    const filled = () =>
      screen
        .getAllByRole('button')
        .filter((button) => !button.className.includes('bg-transparent'))
        .map((button) => button.textContent);
    expect(filled()).toEqual(['Short buzz (200 ms)']);
    fireEvent.click(screen.getByRole('button', { name: 'Long buzz (1 s)' }));
    expect(filled()).toEqual(['Yes']);
  });

  it('stops the buzz and returns to the start block on Stop', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('buzzes for 1000 ms on the long button and stops on unmount', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const { unmount } = started();
    fireEvent.click(screen.getByRole('button', { name: 'Long buzz (1 s)' }));
    expect(vibrate).toHaveBeenLastCalledWith(1000);
    unmount();
    expect(vibrate).toHaveBeenLastCalledWith(0);
  });

  it('stops buzzing when the tab is hidden', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Long buzz (1 s)' }));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'visibilityState');
    expect(vibrate).toHaveBeenLastCalledWith(0);
  });

  it('sends 200 ms, three short and 0 from the other buttons', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Short buzz (200 ms)' }));
    expect(vibrate).toHaveBeenLastCalledWith(200);
    fireEvent.click(screen.getByRole('button', { name: 'Pattern (three short)' }));
    expect(vibrate).toHaveBeenLastCalledWith([200, 100, 200, 100, 200]);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(vibrate).toHaveBeenLastCalledWith(0);
  });

  it('shows the not-supported panel and the iPhone note without vibrate on an iPhone', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      configurable: true,
    });
    renderPage();
    expect(screen.getByText('Not supported')).toBeInTheDocument();
    expect(screen.getByText('iPhones and iPads do not let websites vibrate.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('leaves out the iPhone note on a desktop browser without vibrate', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
      configurable: true,
    });
    renderPage();
    expect(screen.getByText('Not supported')).toBeInTheDocument();
    expect(screen.queryByText('iPhones and iPads do not let websites vibrate.')).toBeNull();
  });

  it('asks Did you feel it? after a buzz and says it works on Yes', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => true), configurable: true });
    started();
    expect(screen.queryByText('Did you feel it?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Short buzz (200 ms)' }));
    expect(screen.getByText('Did you feel it?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.getByText('Vibration works.')).toBeInTheDocument();
    expect(screen.queryByText('A phone stays still when:')).toBeNull();
  });

  it('lists the reasons a phone stays still on No', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => true), configurable: true });
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Long buzz (1 s)' }));
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByText('A phone stays still when:')).toBeInTheDocument();
    expect(screen.getByText('battery saver is on;')).toBeInTheDocument();
    expect(screen.queryByText('The browser refused to vibrate.')).toBeNull();
  });

  it('says the browser refused and lists the reasons when vibrate returns false, without asking', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => false), configurable: true });
    started();
    fireEvent.click(screen.getByRole('button', { name: 'Short buzz (200 ms)' }));
    expect(screen.getByText('The browser refused to vibrate.')).toBeInTheDocument();
    expect(screen.getByText('it is in silent or do-not-disturb mode;')).toBeInTheDocument();
    expect(screen.queryByText('Did you feel it?')).toBeNull();
  });
});
