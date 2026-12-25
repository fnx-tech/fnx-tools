import { FenixAppProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from '../../app/language/languageStore';
import { GamepadPage } from './GamepadPage';

interface FakePadOptions {
  index?: number;
  id?: string;
  mapping?: GamepadMappingType;
  pressed?: number[];
  buttonCount?: number;
  axes?: number[];
  /** `no-effect`: an actuator object without `playEffect`, as some browsers expose. */
  vibration?: boolean | 'no-effect';
}

function fakePad({
  index = 0,
  id = 'Test Controller (STANDARD GAMEPAD)',
  mapping = 'standard',
  pressed = [],
  buttonCount = 17,
  axes = [0, 0, 0, 0],
  vibration = false,
}: FakePadOptions = {}): Gamepad {
  const buttons = Array.from({ length: buttonCount }, (_, button) => {
    const isPressed = pressed.includes(button);
    return { pressed: isPressed, touched: isPressed, value: isPressed ? 1 : 0 };
  });
  const actuator =
    vibration === 'no-effect'
      ? { reset: vi.fn(() => Promise.resolve('complete')) }
      : vibration
        ? { playEffect: vi.fn(() => Promise.resolve('complete')), reset: vi.fn(() => Promise.resolve('complete')) }
        : null;
  // The page reads only these fields; the rest of the browser's Gamepad type is not needed by the fake.
  return {
    index,
    id,
    mapping,
    connected: true,
    timestamp: 0,
    buttons,
    axes,
    vibrationActuator: actuator,
  } as unknown as Gamepad;
}

let pads: (Gamepad | null)[] = [];
let frames: FrameRequestCallback[] = [];

function runFrame() {
  const waiting = frames;
  frames = [];
  act(() => {
    for (const frame of waiting) frame(0);
  });
}

function openPage() {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <GamepadPage />
    </FenixAppProvider>,
  );
}

function sendPadEvent(type: 'gamepadconnected' | 'gamepaddisconnected', gamepad: Gamepad) {
  const event = new Event(type);
  Object.defineProperty(event, 'gamepad', { value: gamepad });
  act(() => {
    window.dispatchEvent(event);
  });
}

beforeEach(() => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
  resetLanguage();
  pads = [];
  frames = [];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((frame: FrameRequestCallback) => {
      frames.push(frame);
      return frames.length;
    }),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'getGamepads');
  window.localStorage.clear();
});

describe('GamepadPage', () => {
  it('draws the pad, its idle buttons and its sticks in colours the brand has', () => {
    openPage();
    pads = [fakePad({ pressed: [] })];
    runFrame();
    const right = screen.getByRole('img', { name: 'Right face button: 0%' });
    expect(right).toHaveClass('fill-surface');
    expect(right.closest('svg')?.querySelector('path')).toHaveClass('fill-surface-inset');
    const stick = screen.getAllByRole('img').find((image) => image.tagName === 'svg' && image.querySelector('circle[stroke-dasharray]'));
    expect(stick?.querySelector('circle')).toHaveClass('fill-surface-inset');
    expect(stick?.querySelector('circle[stroke-dasharray]')).toHaveClass('stroke-text-muted');
  });

  it('asks for a button press, with no button, in the card while no controller is seen', () => {
    openPage();
    expect(screen.getByText('Press any button on the controller.')).toBeInTheDocument();
    expect(screen.getByText('Browsers show a controller only after one of its buttons is pressed.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lights the bottom face button of a standard pad with button 0 pressed', () => {
    openPage();
    pads = [fakePad({ pressed: [0] })];
    runFrame();
    expect(screen.getByRole('heading', { name: 'Test Controller (STANDARD GAMEPAD)' })).toBeInTheDocument();
    expect(screen.getByText('Standard layout')).toBeInTheDocument();
    const bottom = screen.getByRole('img', { name: 'Bottom face button: 100%' });
    expect(bottom).toHaveAttribute('data-lit', 'true');
    expect(screen.getByRole('img', { name: 'Right face button: 0%' })).toHaveAttribute('data-lit', 'false');
  });

  it('lists the buttons a standard pad has beyond the drawn 17, such as a touchpad', () => {
    openPage();
    pads = [fakePad({ buttonCount: 18, pressed: [17] })];
    runFrame();
    expect(screen.getByText('Button 17: 100%')).toBeInTheDocument();
  });

  it('removes a controller from the list when it is disconnected', () => {
    openPage();
    const pad = fakePad();
    pads = [pad];
    sendPadEvent('gamepadconnected', pad);
    expect(screen.getByRole('heading', { name: 'Test Controller (STANDARD GAMEPAD)' })).toBeInTheDocument();
    pads = [null];
    sendPadEvent('gamepaddisconnected', pad);
    expect(screen.queryByRole('heading', { name: 'Test Controller (STANDARD GAMEPAD)' })).not.toBeInTheDocument();
    expect(screen.getByText('Press any button on the controller.')).toBeInTheDocument();
    expect(screen.getByText('Browsers show a controller only after one of its buttons is pressed.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('removes a disconnected controller even if the browser still lists it for a moment', () => {
    openPage();
    const pad = fakePad();
    pads = [pad];
    sendPadEvent('gamepadconnected', pad);
    sendPadEvent('gamepaddisconnected', pad);
    expect(screen.queryByRole('heading', { name: 'Test Controller (STANDARD GAMEPAD)' })).not.toBeInTheDocument();
  });

  it('shows the stick position for each stick', () => {
    openPage();
    pads = [fakePad({ axes: [0.5, -1, 0, 0] })];
    runFrame();
    expect(screen.getByRole('img', { name: 'Left stick: x 0.50, y -1.00' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Right stick: x 0.00, y 0.00' })).toBeInTheDocument();
  });

  it('lists raw axes and buttons for a non-standard pad', () => {
    openPage();
    pads = [fakePad({ id: 'Odd Stick', mapping: '', buttonCount: 3, pressed: [2], axes: [0.25] })];
    runFrame();
    expect(screen.getByText('Not the standard layout')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Bottom face button/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Axis 0 0.25' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Button 2 1.00' })).toBeInTheDocument();
  });

  it('offers a vibration test only where the pad has a vibration actuator, and stops it on leaving', () => {
    openPage();
    const pad = fakePad({ vibration: true });
    pads = [pad, fakePad({ index: 1, id: 'Quiet Pad' })];
    runFrame();
    expect(screen.getAllByRole('button', { name: 'Test vibration' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Test vibration' }));
    // The fake actuator holds Vitest mocks, which the browser type cannot describe.
    const actuator = pad.vibrationActuator as unknown as { playEffect: ReturnType<typeof vi.fn>; reset: ReturnType<typeof vi.fn> };
    expect(actuator.playEffect).toHaveBeenCalledWith('dual-rumble', expect.objectContaining({ duration: 1000 }));
    cleanup();
    expect(actuator.reset).toHaveBeenCalled();
  });

  it('offers no vibration test when the actuator has no playEffect', () => {
    openPage();
    pads = [fakePad({ vibration: 'no-effect' })];
    runFrame();
    expect(screen.getByText('Test Controller (STANDARD GAMEPAD)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Test vibration' })).toBeNull();
  });

  it('stops polling while the tab is hidden and starts again when visible', () => {
    openPage();
    expect(frames).toHaveLength(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cancelAnimationFrame).toHaveBeenCalled();
    frames = [];
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(frames).toHaveLength(1);
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('shows the not-supported panel when the browser has no gamepad support', () => {
    Reflect.deleteProperty(navigator, 'getGamepads');
    openPage();
    expect(screen.getByText('Not supported').closest('[data-slot="empty"]')).toHaveTextContent('Game controllers');
  });

  it('shows the not-supported panel and stops polling when reading the controllers throws', () => {
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        throw new DOMException('Blocked by permissions policy', 'SecurityError');
      },
    });
    openPage();
    runFrame();
    expect(screen.getByText('Not supported').closest('[data-slot="empty"]')).toHaveTextContent('Game controllers');
    expect(frames).toHaveLength(0);
  });
});
