import { FenixAppProvider } from '@fenix/ui';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConnectionsPage } from './ConnectionsPage';

function fake(target: object, name: string, value: unknown) {
  Object.defineProperty(target, name, { value, configurable: true });
}

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <ConnectionsPage />
    </FenixAppProvider>,
  );
}

/** Lets a test finish the NFC scan call and send tags. */
class FakeReader extends EventTarget {
  static last: FakeReader | null = null;
  signal: AbortSignal | undefined;
  constructor() {
    super();
    FakeReader.last = this;
  }
  scan(options?: { signal?: AbortSignal }) {
    this.signal = options?.signal;
    return Promise.resolve();
  }
  see(serialNumber: string, records: number) {
    const event = Object.assign(new Event('reading'), { serialNumber, message: { records: new Array(records).fill({}) } });
    this.dispatchEvent(event);
  }
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'bluetooth');
  Reflect.deleteProperty(navigator, 'usb');
  Reflect.deleteProperty(window, 'NDEFReader');
  FakeReader.last = null;
  vi.unstubAllGlobals();
});

describe('ConnectionsPage', () => {
  it('shows a one-line not-supported note for each feature the browser lacks, naming it', () => {
    renderPage();
    expect(screen.getAllByText(/is not available in this browser/)).toHaveLength(3);
    expect(screen.getByText(/Bluetooth/, { selector: '[data-unsupported]' })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="empty"]')).toBeNull();
  });

  it('says https is needed on an insecure address', () => {
    vi.stubGlobal('isSecureContext', false);
    renderPage();
    expect(screen.getAllByText(/https/)).toHaveLength(3);
  });

  it('shows no error when the Bluetooth chooser is cancelled', async () => {
    const requestDevice = vi.fn(() => Promise.reject(new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')));
    fake(navigator, 'bluetooth', { requestDevice });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find Bluetooth devices/ }));
    await waitFor(() => expect(requestDevice).toHaveBeenCalledWith({ acceptAllDevices: true }));
    await waitFor(() => expect(screen.queryByText('Waiting for your choice…')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Permission refused')).not.toBeInTheDocument();
  });

  it('says the browser could not complete it when Chrome has no Bluetooth adapter', async () => {
    const requestDevice = vi.fn(() => Promise.reject(new DOMException('Bluetooth adapter not available.', 'NotFoundError')));
    fake(navigator, 'bluetooth', { requestDevice });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find Bluetooth devices/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The browser could not complete this. Try again.');
  });

  it('says so without opening the chooser when the browser reports no Bluetooth adapter', async () => {
    const requestDevice = vi.fn();
    fake(navigator, 'bluetooth', { requestDevice, getAvailability: () => Promise.resolve(false) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find Bluetooth devices/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(requestDevice).not.toHaveBeenCalled();
  });

  it('opens the chooser when the browser reports a Bluetooth adapter', async () => {
    const requestDevice = vi.fn(() => Promise.resolve({ name: 'Mouse Y', id: 'id9' }));
    fake(navigator, 'bluetooth', { requestDevice, getAvailability: () => Promise.resolve(true) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find Bluetooth devices/ }));
    expect(await screen.findByText('Mouse Y')).toBeInTheDocument();
  });

  it('shows no error when the USB chooser is closed without a choice', async () => {
    const requestDevice = vi.fn(() => Promise.reject(new DOMException('No device selected.', 'NotFoundError')));
    fake(navigator, 'usb', { requestDevice });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find USB devices/ }));
    await waitFor(() => expect(requestDevice).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Waiting for your choice…')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("shows the chosen Bluetooth device's name and id", async () => {
    fake(navigator, 'bluetooth', { requestDevice: () => Promise.resolve({ name: 'Headset X', id: 'abc123' }) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find Bluetooth devices/ }));
    expect(await screen.findByText('Headset X')).toBeInTheDocument();
    expect(screen.getByText('abc123')).toBeInTheDocument();
  });

  it("shows the chosen USB device's name and ids, asking with empty filters", async () => {
    const requestDevice = vi.fn(() =>
      Promise.resolve({ productName: 'Flash Drive', manufacturerName: 'Acme', vendorId: 0x1234, productId: 0x00ab }),
    );
    fake(navigator, 'usb', { requestDevice });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find USB devices/ }));
    expect(await screen.findByText('Flash Drive')).toBeInTheDocument();
    expect(requestDevice).toHaveBeenCalledWith({ filters: [] });
    expect(screen.getByText('0x1234')).toBeInTheDocument();
    expect(screen.getByText('0x00ab')).toBeInTheDocument();
  });

  it('shows the permission panel when the chooser is refused', async () => {
    fake(navigator, 'usb', { requestDevice: () => Promise.reject(new DOMException('no', 'SecurityError')) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find USB devices/ }));
    expect(await screen.findByText('Permission refused')).toBeInTheDocument();
  });

  it('starts an NFC scan, shows a tag seen, and stops', async () => {
    fake(window, 'NDEFReader', FakeReader);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument();
    act(() => FakeReader.last?.see('04:A1:B2', 2));
    expect(screen.getByText('04:A1:B2')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(FakeReader.last?.signal?.aborted).toBe(true);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});
