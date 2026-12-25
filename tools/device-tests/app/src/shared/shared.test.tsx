import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { Camera } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotSupportedPanel } from './NotSupportedPanel';
import { PermissionRefusedPanel } from './PermissionRefusedPanel';
import { StartStopButton } from './StartStopButton';
import { supportOf } from './supportOf';
import { TestStartPanel } from './TestStartPanel';
import { useMediaDevices } from './useMediaDevices';
import { usePageCleanup } from './usePageCleanup';

function setSecure(value: boolean) {
  Object.defineProperty(window, 'isSecureContext', { value, configurable: true });
}

interface FakeDevice {
  deviceId: string;
  kind: string;
  label: string;
}

function fakeMediaDevices(initial: FakeDevice[]) {
  let list = initial;
  const target = new EventTarget();
  const media = {
    enumerateDevices: () => Promise.resolve(list),
    getUserMedia: () => Promise.reject(new Error('not used')),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  };
  Object.defineProperty(navigator, 'mediaDevices', { value: media, configurable: true });
  return {
    change(next: FakeDevice[]) {
      list = next;
      target.dispatchEvent(new Event('devicechange'));
    },
  };
}

afterEach(() => {
  setSecure(true);
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('supportOf', () => {
  it('asks for https for the camera and microphone on a plain http address', () => {
    setSecure(false);
    expect(supportOf('mediaDevices')).toBe('needs-https');
  });

  it('says missing when a secure page has no media devices', () => {
    setSecure(true);
    expect(supportOf('mediaDevices')).toBe('missing');
  });

  it('says ok when a secure page has them', () => {
    setSecure(true);
    fakeMediaDevices([]);
    expect(supportOf('mediaDevices')).toBe('ok');
  });

  it('does not ask for https for sound', () => {
    setSecure(false);
    expect(supportOf('audioContext')).not.toBe('needs-https');
  });

  it('says sound is missing when only the prefixed webkitAudioContext exists', () => {
    vi.stubGlobal('AudioContext', undefined);
    Reflect.deleteProperty(window, 'AudioContext');
    vi.stubGlobal('webkitAudioContext', class {});
    expect(supportOf('audioContext')).toBe('missing');
    vi.unstubAllGlobals();
  });

  it('says full screen is missing when only the prefixed webkitRequestFullscreen exists', () => {
    const root = document.documentElement;
    Reflect.deleteProperty(Element.prototype, 'requestFullscreen');
    Reflect.deleteProperty(root, 'requestFullscreen');
    Object.defineProperty(root, 'webkitRequestFullscreen', { value: () => undefined, configurable: true });
    expect(supportOf('fullscreen')).toBe('missing');
    Reflect.deleteProperty(root, 'webkitRequestFullscreen');
  });
});

describe('NotSupportedPanel', () => {
  it('names what is missing under the test icon', () => {
    render(<NotSupportedPanel what="The camera" reason="missing" icon={Camera} />);
    const panel = screen.getByText('Not supported').closest('[data-slot="empty"]');
    expect(panel).toHaveTextContent('The camera is not available in this browser.');
    expect(panel?.querySelector('svg')).not.toBeNull();
  });

  it('says https is needed with the lock', () => {
    render(<NotSupportedPanel what="The camera" reason="needs-https" icon={Camera} />);
    const panel = screen.getByText('Not supported').closest('[data-slot="empty"]');
    expect(panel).toHaveAttribute('data-kind', 'no-access');
    expect(panel).toHaveTextContent('The camera only works on a secure (https) address.');
  });
});

describe('PermissionRefusedPanel', () => {
  it('asks again when Try again is pressed', () => {
    const onRetry = vi.fn();
    render(<PermissionRefusedPanel what="the camera" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Permission refused');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('gives Try again the full tap size', () => {
    render(<PermissionRefusedPanel what="the camera" onRetry={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Try again' })).not.toHaveClass('h-8');
  });
});

describe('useMediaDevices', () => {
  it('names unnamed devices "Device {n}"', async () => {
    fakeMediaDevices([{ deviceId: 'a', kind: 'videoinput', label: '' }]);
    const { result } = renderHook(() => useMediaDevices('videoinput'));
    await waitFor(() => expect(result.current.devices).toEqual([{ id: 'a', key: 'a', label: 'Device 1' }]));
  });

  it('falls back to the default when the chosen device leaves the list', async () => {
    const devices = fakeMediaDevices([
      { deviceId: 'default', kind: 'audioinput', label: 'Default' },
      { deviceId: 'headset', kind: 'audioinput', label: 'Headset' },
      { deviceId: 'cam', kind: 'videoinput', label: 'Camera' },
    ]);
    const { result } = renderHook(() => useMediaDevices('audioinput'));
    await waitFor(() => expect(result.current.devices).toHaveLength(2));
    act(() => result.current.choose('headset'));
    expect(result.current.chosenId).toBe('headset');

    act(() => devices.change([{ deviceId: 'default', kind: 'audioinput', label: 'Default' }]));
    await waitFor(() => expect(result.current.devices).toHaveLength(1));
    expect(result.current.chosenId).toBe('default');
  });
});

describe('useMediaDevices before permission', () => {
  it('gives devices without an id distinct keys and chooses none of them', async () => {
    fakeMediaDevices([
      { deviceId: '', kind: 'videoinput', label: '' },
      { deviceId: '', kind: 'videoinput', label: '' },
    ]);
    const { result } = renderHook(() => useMediaDevices('videoinput'));
    await waitFor(() => expect(result.current.devices).toHaveLength(2));
    expect(result.current.devices.map((device) => device.key)).toEqual(['unnamed-0', 'unnamed-1']);
    expect(result.current.chosenId).toBeNull();
    act(() => result.current.choose(''));
    expect(result.current.chosenId).toBeNull();
  });
});

describe('useMediaDevices reads', () => {
  it('keeps the newer list when an older read finishes last', async () => {
    const pending: Array<(list: FakeDevice[]) => void> = [];
    const target = new EventTarget();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        enumerateDevices: () => new Promise<FakeDevice[]>((resolve) => pending.push(resolve)),
        addEventListener: target.addEventListener.bind(target),
        removeEventListener: target.removeEventListener.bind(target),
      },
      configurable: true,
    });
    const { result } = renderHook(() => useMediaDevices('videoinput'));
    act(() => target.dispatchEvent(new Event('devicechange')));
    expect(pending).toHaveLength(2);
    await act(async () => {
      pending[1]?.([{ deviceId: 'new', kind: 'videoinput', label: 'New' }]);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.chosenId).toBe('new'));
    await act(async () => {
      pending[0]?.([{ deviceId: 'old', kind: 'videoinput', label: 'Old' }]);
      await Promise.resolve();
    });
    expect(result.current.devices.map((device) => device.id)).toEqual(['new']);
  });

  it('stays on the default when the chosen device comes back', async () => {
    const both = [
      { deviceId: 'default', kind: 'audioinput', label: 'Default' },
      { deviceId: 'headset', kind: 'audioinput', label: 'Headset' },
    ];
    const devices = fakeMediaDevices(both);
    const { result } = renderHook(() => useMediaDevices('audioinput'));
    await waitFor(() => expect(result.current.devices).toHaveLength(2));
    act(() => result.current.choose('headset'));
    act(() => devices.change([{ deviceId: 'default', kind: 'audioinput', label: 'Default' }]));
    await waitFor(() => expect(result.current.devices).toHaveLength(1));
    act(() => devices.change(both));
    await waitFor(() => expect(result.current.devices).toHaveLength(2));
    expect(result.current.chosenId).toBe('default');
  });
});

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Reflect.deleteProperty(document, 'visibilityState');
}

describe('usePageCleanup', () => {
  it('stops when the tab is hidden, and not again when the page leaves while hidden', () => {
    const stop = vi.fn();
    const { unmount } = renderHook(() => usePageCleanup(stop));
    setHidden(true);
    expect(stop).toHaveBeenCalledTimes(1);
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('stops once more after the tab was shown again and the page leaves', () => {
    const stop = vi.fn();
    const { unmount } = renderHook(() => usePageCleanup(stop));
    setHidden(true);
    setHidden(false);
    unmount();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('stops on pagehide, once, even when the tab then turns hidden', () => {
    const stop = vi.fn();
    const { unmount } = renderHook(() => usePageCleanup(stop));
    window.dispatchEvent(new Event('pagehide'));
    setHidden(true);
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('stops when the page unmounts', () => {
    const stop = vi.fn();
    const { unmount } = renderHook(() => usePageCleanup(stop));
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe('StartStopButton', () => {
  it('reads Start while idle and calls onStart', () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<StartStopButton running={false} onStart={onStart} onStop={onStop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledOnce();
    expect(onStop).not.toHaveBeenCalled();
  });

  it('reads Stop while running and calls onStop', () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<StartStopButton running onStart={onStart} onStop={onStop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('can be disabled', () => {
    render(<StartStopButton running={false} onStart={vi.fn()} onStop={vi.fn()} disabled />);
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });
});

describe('TestStartPanel', () => {
  const panel = (props: { busy?: boolean; onCancel?: () => void }) => (
    <TestStartPanel icon={Camera} title="Title" description="Body" onStart={vi.fn()} {...props} />
  );

  it('offers no Cancel while idle', () => {
    render(panel({ onCancel: vi.fn() }));
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('offers no Cancel while busy when the test gives no way to cancel', () => {
    render(panel({ busy: true }));
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('shows Cancel beside the busy Start and calls onCancel', () => {
    const onCancel = vi.fn();
    render(panel({ busy: true, onCancel }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
