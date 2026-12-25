import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import { KeyboardPage } from './KeyboardPage';

function keyCap(container: HTMLElement, code: string): HTMLElement {
  const cap = container.querySelector<HTMLElement>(`[data-code="${code}"]`);
  if (cap === null) throw new Error(`No key ${code}`);
  return cap;
}

function start() {
  fireEvent.click(screen.getByRole('button', { name: /^(Start|ابدأ)$/ }));
}

afterEach(() => {
  document.documentElement.removeAttribute('dir');
  localStorage.clear();
  resetLanguage();
  Reflect.deleteProperty(navigator, 'platform');
  Reflect.deleteProperty(navigator, 'userAgentData');
});

describe('KeyboardPage', () => {
  it('shows the keyboard mark, one primary Start and no drawing before Start', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(screen.getByText('Press keys and watch them light')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(container.querySelector('[data-code="KeyQ"]')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Full size' })).toBeInTheDocument();
  });

  it('draws an idle key on the surface colour the brand has', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(keyCap(container, 'KeyQ')).toHaveClass('bg-surface');
  });

  it('marks Q as pressed after a keydown with code KeyQ', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'q', code: 'KeyQ' });
    expect(keyCap(container, 'KeyQ')).toHaveAttribute('data-state', 'held');
    fireEvent.keyUp(window, { key: 'q', code: 'KeyQ' });
    expect(keyCap(container, 'KeyQ')).toHaveAttribute('data-state', 'pressed');
    expect(keyCap(container, 'KeyW')).toHaveAttribute('data-state', 'idle');
  });

  it('keeps Q at the start of the first letter row in right to left', () => {
    document.documentElement.setAttribute('dir', 'rtl');
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    const q = keyCap(container, 'KeyQ');
    expect(q.closest('[dir]')).toHaveAttribute('dir', 'ltr');
    const letters = [...container.querySelectorAll<HTMLElement>(`[data-row="${q.dataset.row}"]`)].filter((cap) =>
      cap.dataset.code?.startsWith('Key'),
    );
    expect(letters[0]).toBe(q);
  });

  it('shows the last key in the readout', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'a', code: 'KeyA', location: 0, repeat: true });
    expect(screen.getByTestId('keyboard-last-code')).toHaveTextContent('KeyA');
    expect(screen.getByTestId('keyboard-last-key')).toHaveTextContent('a');
    expect(screen.getByTestId('keyboard-last-repeat')).toHaveTextContent('Yes');
  });

  it('stops Tab, Space, arrows and F-keys from moving the page while testing, not before', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(fireEvent.keyDown(window, { key: 'Tab', code: 'Tab' })).toBe(true);
    start();
    for (const code of ['Tab', 'Space', 'ArrowDown', 'F5']) {
      expect(fireEvent.keyDown(window, { key: code, code })).toBe(false);
    }
    expect(fireEvent.keyDown(window, { key: 'q', code: 'KeyQ' })).toBe(true);
  });

  it('stops PageUp, PageDown, Home and End from scrolling the page while testing, not before', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(fireEvent.keyDown(window, { key: 'PageUp', code: 'PageUp' })).toBe(true);
    start();
    for (const code of ['PageUp', 'PageDown', 'Home', 'End']) {
      expect(fireEvent.keyDown(window, { key: code, code })).toBe(false);
    }
  });

  it('stops the Alt key release from opening the browser menu while testing, not before', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })).toBe(true);
    start();
    expect(fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })).toBe(false);
  });

  it('shows the Escape note while testing and stops after Escape twice', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(screen.getByText('Testing: press Escape twice to leave.')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(fireEvent.keyDown(window, { key: 'Tab', code: 'Tab' })).toBe(true);
  });

  it('clears the marks on Reset', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'q', code: 'KeyQ' });
    fireEvent.keyUp(window, { key: 'q', code: 'KeyQ' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(keyCap(container, 'KeyQ')).toHaveAttribute('data-state', 'idle');
  });

  it('draws the ISO extra key only in the ISO layout and drops the number pad on a laptop', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(container.querySelector('[data-code="IntlBackslash"]')).toBeNull();
    expect(container.querySelector('[data-code="Numpad5"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'ISO' }));
    expect(container.querySelector('[data-code="IntlBackslash"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Laptop' }));
    expect(container.querySelector('[data-code="Numpad5"]')).toBeNull();
  });

  it('shows the character the layout map gives', async () => {
    const layout = new Map([['KeyQ', 'ض']]);
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { getLayoutMap: () => Promise.resolve(layout) } });
    try {
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      await act(async () => {});
      expect(keyCap(container, 'KeyQ')).toHaveTextContent('ض');
      expect(keyCap(container, 'KeyW')).toHaveTextContent('W');
    } finally {
      Reflect.deleteProperty(navigator, 'keyboard');
    }
  });

  it('moves focus to the keyboard drawing on Start, so Enter and Space are marked and testing goes on', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    const drawing = screen.getByRole('region', { name: 'Keyboard drawing' });
    expect(drawing).toHaveFocus();
    expect(fireEvent.keyDown(drawing, { key: 'Enter', code: 'Enter' })).toBe(false);
    expect(fireEvent.keyUp(drawing, { key: 'Enter', code: 'Enter' })).toBe(false);
    expect(fireEvent.keyDown(drawing, { key: ' ', code: 'Space' })).toBe(false);
    expect(fireEvent.keyUp(drawing, { key: ' ', code: 'Space' })).toBe(false);
    expect(keyCap(container, 'Enter')).toHaveAttribute('data-state', 'pressed');
    expect(keyCap(container, 'Space')).toHaveAttribute('data-state', 'pressed');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('keeps testing when another key comes between two Escapes, even a repeating one', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    fireEvent.keyDown(window, { key: 'a', code: 'KeyA', repeat: true });
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  it('does not count a key event with no code', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'Process', code: '' });
    expect(screen.getByText('Keys pressed:', { exact: false })).toHaveTextContent('Keys pressed: 0');
  });

  it('lets go of held keys when the window loses focus or Meta is released', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'q', code: 'KeyQ' });
    fireEvent.blur(window);
    expect(keyCap(container, 'KeyQ')).toHaveAttribute('data-state', 'pressed');
    fireEvent.keyDown(window, { key: 'Meta', code: 'MetaLeft' });
    fireEvent.keyDown(window, { key: 'w', code: 'KeyW' });
    fireEvent.keyUp(window, { key: 'Meta', code: 'MetaLeft' });
    expect(keyCap(container, 'KeyW')).toHaveAttribute('data-state', 'pressed');
  });

  it('stops listening when the page closes', () => {
    const { unmount } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    unmount();
    expect(fireEvent.keyDown(window, { key: 'Tab', code: 'Tab' })).toBe(true);
  });

  it('explains the two key colours under the drawing', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    const legend = screen.getByTestId('keyboard-legend');
    expect(legend).toHaveTextContent('Held down now');
    expect(legend).toHaveTextContent('Pressed at least once');
  });

  it('marks the two key colours with square dots, not hand-drawn boxes', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    const dots = screen.getByTestId('keyboard-legend').querySelectorAll('[data-slot="dot"]');
    expect(dots).toHaveLength(2);
  });

  it('draws the keys the browser never receives as key caps, shortcuts left to right', () => {
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    const caps = [...container.querySelectorAll('li kbd[data-slot="kbd"]')].map((cap) => cap.textContent);
    expect(caps).toEqual(['Fn', 'Alt', 'Tab', 'Print Screen', 'Ctrl', 'W', 'Ctrl', 'T', 'Ctrl', 'N']);
    const altCap = [...container.querySelectorAll('li kbd[data-slot="kbd"]')].find((cap) => cap.textContent === 'Alt');
    expect(altCap?.closest('[data-slot="kbd-group"]')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText(/which the keyboard handles itself/)).toBeInTheDocument();
  });

  it('keeps the key caps in the Arabic sentences', () => {
    chooseLanguage('ar');
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(container.querySelectorAll('li kbd[data-slot="kbd"]')).toHaveLength(10);
    expect(screen.getByText(/فلوحة المفاتيح تعالجه بنفسها/)).toBeInTheDocument();
  });

  it('sets the last key in the body font so Arabic letters join', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    fireEvent.keyDown(window, { key: 'a', code: 'KeyA' });
    expect(screen.getByTestId('keyboard-last-key').parentElement?.className).not.toMatch(/mono/);
    expect(screen.getByTestId('keyboard-last-code').parentElement?.className).toMatch(/mono/);
  });

  it('starts with the laptop layout on a narrow screen', async () => {
    const original = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...original(query), matches: query.startsWith('(max-width') });
    try {
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      await waitFor(() => expect(container.querySelector('[data-code="Numpad1"]')).toBeNull());
      expect(container.querySelector('[data-code="KeyQ"]')).not.toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it('labels the Meta key Cmd on a Mac and Win elsewhere', () => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
    const mac = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(keyCap(mac.container, 'MetaLeft')).toHaveTextContent('⌘ Cmd');
    mac.unmount();
    Object.defineProperty(navigator, 'platform', { value: 'Win32', configurable: true });
    const windows = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(keyCap(windows.container, 'MetaLeft')).toHaveTextContent('Win');
  });

  it('reads an iPad from userAgentData as Apple', () => {
    Object.defineProperty(navigator, 'userAgentData', { value: { platform: 'iPad' }, configurable: true });
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(keyCap(container, 'MetaLeft')).toHaveTextContent('⌘ Cmd');
  });

  it('keeps the English legends on the caps in Arabic', () => {
    chooseLanguage('ar');
    const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    expect(keyCap(container, 'Backspace')).toHaveTextContent('Backspace');
    expect(keyCap(container, 'Enter')).toHaveTextContent('Enter');
    expect(keyCap(container, 'Space')).toHaveTextContent('Space');
  });

  describe('on a phone', () => {
    function touchOnly() {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    }
    afterEach(() => {
      vi.restoreAllMocks();
      Reflect.deleteProperty(navigator, 'maxTouchPoints');
    });

    it('offers a field that opens the on-screen keyboard where only touch is found', () => {
      touchOnly();
      render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      expect(screen.queryByRole('textbox')).toBeNull();
      start();
      expect(screen.getByRole('textbox', { name: 'Tap here to open the keyboard' })).toBeInTheDocument();
      expect(screen.getByText('On-screen keyboards do not report every key.')).toBeInTheDocument();
    });

    it('has no such field on a desktop', () => {
      render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('lights the key of what is typed in the field, and focuses the field on Start', () => {
      touchOnly();
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      const field = screen.getByRole('textbox', { name: 'Tap here to open the keyboard' });
      expect(field).toHaveFocus();
      fireEvent.input(field, { target: { value: 'q' } });
      expect(keyCap(container, 'KeyQ')).toHaveAttribute('data-state', 'pressed');
    });

    it('lights Backspace when the on-screen keyboard deletes a character', () => {
      touchOnly();
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      const field = screen.getByRole('textbox', { name: 'Tap here to open the keyboard' });
      fireEvent.input(field, { target: { value: 'q' } });
      fireEvent.input(field, { target: { value: '' }, inputType: 'deleteContentBackward' });
      expect(keyCap(container, 'Backspace')).toHaveAttribute('data-state', 'pressed');
    });

    it('lights Enter when the on-screen keyboard sends a line break', () => {
      touchOnly();
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      const field = screen.getByRole('textbox', { name: 'Tap here to open the keyboard' });
      fireEvent.input(field, { target: { value: '' }, inputType: 'insertLineBreak' });
      expect(keyCap(container, 'Enter')).toHaveAttribute('data-state', 'pressed');
    });

    it('lights the key that carries a typed shifted symbol on a US layout', () => {
      touchOnly();
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      const field = screen.getByRole('textbox', { name: 'Tap here to open the keyboard' });
      fireEvent.input(field, { target: { value: '!' } });
      fireEvent.input(field, { target: { value: '!?' } });
      expect(keyCap(container, 'Digit1')).toHaveAttribute('data-state', 'pressed');
      expect(keyCap(container, 'Slash')).toHaveAttribute('data-state', 'pressed');
    });

    it('lights a key by its character when the press has no code', () => {
      touchOnly();
      const { container } = render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      fireEvent.keyDown(window, { key: 'w', code: '' });
      expect(keyCap(container, 'KeyW')).toHaveAttribute('data-state', 'pressed');
    });

    it('hides the field once a physical keyboard has sent a key', () => {
      touchOnly();
      render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
      start();
      fireEvent.keyDown(window, { key: 'a', code: 'KeyA' });
      expect(screen.queryByRole('textbox')).toBeNull();
    });
  });

  it('labels the layout choice', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    expect(screen.getByRole('group', { name: 'Keyboard layout' })).toBeInTheDocument();
    expect(screen.getByText('Keyboard layout', { selector: 'legend' })).toBeInTheDocument();
  });

  it('scrolls the drawing sideways inside its own scroll area', () => {
    render(<KeyboardPage />, { wrapper: DeviceCapabilitiesProvider });
    start();
    const scroll = screen.getByTestId('keyboard-scroll');
    expect(scroll).toHaveAttribute('data-orientation', 'horizontal');
    expect(scroll).toContainElement(screen.getByTestId('keyboard-drawing'));
  });
});
