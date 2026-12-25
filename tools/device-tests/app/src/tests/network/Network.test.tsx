import { FenixAppProvider } from '@fenix/ui';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NetworkPage } from './NetworkPage';

function fake(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true });
}

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <NetworkPage />
    </FenixAppProvider>,
  );
}

function cellOf(label: string) {
  return within(screen.getByRole('row', { name: new RegExp(`^${label}`) })).getAllByRole('cell')[1];
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'onLine');
  Reflect.deleteProperty(navigator, 'connection');
});

describe('NetworkPage', () => {
  it('flips between online and offline on the window events', () => {
    fake('onLine', true);
    renderPage();
    expect(cellOf('Connection now')).toHaveTextContent('Online');
    act(() => {
      fake('onLine', false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(cellOf('Connection now')).toHaveTextContent('Offline');
    act(() => {
      fake('onLine', true);
      window.dispatchEvent(new Event('online'));
    });
    expect(cellOf('Connection now')).toHaveTextContent('Online');
  });

  it("shows the browser's estimates, labelled as estimates, when the Network Information API is present", () => {
    fake('connection', Object.assign(new EventTarget(), { effectiveType: '4g', downlink: 9.5, rtt: 50, saveData: true, type: 'wifi' }));
    renderPage();
    expect(cellOf('Speed class')).toHaveTextContent('4g');
    expect(cellOf('Download speed')).toHaveTextContent('9.5 Mb/s');
    expect(cellOf('Round-trip time')).toHaveTextContent('50 ms');
    expect(cellOf('Data saver')).toHaveTextContent('On');
    expect(cellOf('Connection type')).toHaveTextContent('wifi');
    expect(screen.getByText("Speed class (browser's estimate)")).toBeInTheDocument();
  });

  it('marks the estimate rows missing, but not the online row, when the API is absent', () => {
    fake('onLine', true);
    renderPage();
    expect(cellOf('Connection now')).toHaveTextContent('Online');
    for (const label of ['Speed class', 'Download speed', 'Round-trip time', 'Data saver', 'Connection type']) {
      expect(cellOf(label)).toHaveTextContent('Not available in this browser');
    }
  });

  it('says a real speed test is not possible here', () => {
    renderPage();
    expect(screen.getByText(/real speed test is not possible/)).toBeInTheDocument();
  });
});
