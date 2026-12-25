import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from '../app/language/languageStore';
import { emptyResult, idleRun, type ResultState, type SpeedResult, type SpeedRun } from '../speed/runState';
import type { UseSpeedRunReturn } from '../speed/useSpeedRun';

function Providers({ children }: { children: ReactNode }) {
  return (
    <FenixAppProvider app="fenix">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>{children}</TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}

/** Draws `ui` inside the app's providers; `rerender` keeps them. */
export function renderPage(ui: ReactElement, language = 'en') {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguage();
  return render(ui, { wrapper: Providers });
}

export function result(state: ResultState, fields: Partial<SpeedResult> = {}): SpeedResult {
  return { ...emptyResult(state), ...fields };
}

/** A finished nearby result with every figure. */
export function finishedNearby(fields: Partial<SpeedResult> = {}): SpeedResult {
  return result('finished', {
    place: { city: 'Frankfurt', country: 'DE' },
    downloadMbps: 100,
    uploadMbps: 40,
    delayMs: 12,
    jitterMs: 3,
    packetLossPercent: 0,
    ...fields,
  });
}

/** A finished abroad result with every figure. */
export function finishedAbroad(fields: Partial<SpeedResult> = {}): SpeedResult {
  return result('finished', {
    place: { city: 'Berlin', country: 'DE' },
    downloadMbps: 70,
    uploadMbps: 20,
    delayMs: 60,
    resentPercent: 0.5,
    ...fields,
  });
}

export function fakeSpeed(run: Partial<SpeedRun> = {}) {
  const speed: UseSpeedRunReturn = { run: { ...idleRun(), ...run }, start: vi.fn(), startExtra: vi.fn(), stop: vi.fn() };
  return speed;
}

/** Elements whose whole text is `text` and that have no child with the same text: finds a phrase split by `bdi`. */
export function allByWholeText(text: string): HTMLElement[] {
  return screen.getAllByText((_content, element) => {
    if (element === null || element.textContent !== text) return false;
    return !Array.from(element.children).some((child) => child.textContent === text);
  });
}
