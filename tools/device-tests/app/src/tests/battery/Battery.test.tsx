import { FenixAppProvider } from '@fenix/ui';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BatteryPage } from './BatteryPage';
import { batteryWords } from './words';

class FakeBattery extends EventTarget {
  level = 0.42;
  charging = true;
  chargingTime = 1800;
  dischargingTime = Number.POSITIVE_INFINITY;
}

function renderPage() {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <BatteryPage />
    </FenixAppProvider>,
  );
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'getBattery');
});

describe('BatteryPage', () => {
  it('shows 42% and the charging line for a charging battery at 0.42', async () => {
    const battery = new FakeBattery();
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    renderPage();
    expect(await screen.findByText('42%')).toBeInTheDocument();
    expect(screen.getByText('Charging')).toBeInTheDocument();
    expect(screen.getByText('min', { exact: false })).toHaveTextContent('\u206630\u2069 min');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText(batteryWords('battery.same-reading'))).not.toBeInTheDocument();
  });

  it('updates on the battery events and says unknown without a time', async () => {
    const battery = new FakeBattery();
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    renderPage();
    await screen.findByText('42%');
    act(() => {
      battery.level = 0.4;
      battery.charging = false;
      battery.chargingTime = Number.POSITIVE_INFINITY;
      battery.dischargingTime = Number.POSITIVE_INFINITY;
      battery.dispatchEvent(new Event('levelchange'));
      battery.dispatchEvent(new Event('chargingchange'));
    });
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Not charging')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('says the page is not allowed to read the battery when getBattery is refused', async () => {
    Object.defineProperty(navigator, 'getBattery', {
      value: () => Promise.reject(new DOMException('blocked', 'NotAllowedError')),
      configurable: true,
    });
    renderPage();
    const panel = await screen.findByText(batteryWords('battery.blocked'));
    expect(panel.closest('[data-slot="empty"]')).toHaveAttribute('data-kind', 'no-access');
    expect(screen.queryByText('Not supported')).not.toBeInTheDocument();
    expect(screen.queryByText('Reading the battery…')).not.toBeInTheDocument();
  });

  it('shows the normal cards and a same-reading note for a full, charging reading with no times', async () => {
    const battery = new FakeBattery();
    battery.level = 1;
    battery.chargingTime = 0;
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    renderPage();
    expect(await screen.findByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Charging')).toBeInTheDocument();
    expect(screen.getByText('Fully charged')).toBeInTheDocument();
    expect(screen.getByText(batteryWords('battery.same-reading'))).toBeInTheDocument();
  });

  it('says fully charged, not 0 min, when charging at 0 seconds with a battery that reports a discharge time', async () => {
    const battery = new FakeBattery();
    battery.level = 1;
    battery.chargingTime = 0;
    battery.dischargingTime = 3600;
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    renderPage();
    expect(await screen.findByText('Fully charged')).toBeInTheDocument();
    expect(screen.queryByText('0 min', { exact: false })).not.toBeInTheDocument();
  });

  it('shows level, charging state and time as three cards, toned by level', async () => {
    const battery = new FakeBattery();
    battery.level = 0.15;
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    const { container } = renderPage();
    await screen.findByText('15%');
    expect(container.querySelectorAll('[data-slot="stat-card"]')).toHaveLength(3);
    expect(container.querySelector('[data-slot="card"] [data-slot="stat-card"]')).not.toBeNull();
    expect(screen.getByText('Battery level')).toBeInTheDocument();
    expect(screen.getByText('Charging state')).toBeInTheDocument();
  });

  it('shows its card with no Start button as soon as the reading arrives', async () => {
    const battery = new FakeBattery();
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(battery), configurable: true });
    renderPage();
    expect(screen.getByText('Reading the battery…').closest('[data-slot="card"]')).not.toBeNull();
    await screen.findByText('42%');
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('shows the not-supported panel without getBattery', () => {
    renderPage();
    expect(screen.getByText('Not supported').closest('[data-slot="empty"]')).toBeInTheDocument();
  });
});
