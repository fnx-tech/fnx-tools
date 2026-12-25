import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeedRun } from '../speed/runState';
import { CLOUDFLARE_LIBRARY_URL, MLAB_LIBRARY_URL } from './AboutSection';
import { CLOUDFLARE_PRIVACY_URL, MLAB_PRIVACY_URL } from './PolicyLinks';
import { allByWholeText, fakeSpeed, finishedAbroad, finishedNearby, renderPage, result } from './pageTestHelpers';
import { SpeedTestPage } from './SpeedTestPage';
import { CHOICES_STORAGE_KEY } from './savedChoices';

const NOTICE =
  'Uses data. M-Lab publishes the abroad result with your IP address, and this cannot be undone. Pressing Start test means you agree.';

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

/** Each row's head: its name, the line under it and its small figures, nearby first. */
function heads() {
  return Array.from(document.querySelectorAll('[data-slot="result-head"]')).map((head) => head.textContent);
}

function expectNewTabLink(link: HTMLElement, url: string) {
  expect(link).toHaveAttribute('href', url);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
}

describe('SpeedTestPage before Start', () => {
  it('asks nothing of the network until Start is pressed', () => {
    const fetchSpy = vi.fn();
    const socketSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('WebSocket', socketSpy);
    renderPage(<SpeedTestPage />);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(socketSpy).not.toHaveBeenCalled();
  });

  it('shows the notice under Start, with both privacy links opening in a new tab', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    const note = screen.getByRole('note');
    expect(within(note).getByText(NOTICE)).toBeInTheDocument();
    expectNewTabLink(within(note).getByRole('link', { name: 'M-Lab privacy policy' }), MLAB_PRIVACY_URL);
    expectNewTabLink(within(note).getByRole('link', { name: 'Cloudflare privacy policy' }), CLOUDFLARE_PRIVACY_URL);
  });

  it('shows each privacy link by the company name, with the whole policy name spoken', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    const note = screen.getByRole('note');
    expect(within(note).getByText('Privacy policies:')).toBeInTheDocument();
    expect(within(note).getByRole('link', { name: 'M-Lab privacy policy' })).toHaveTextContent(/^M-Lab$/);
    expect(within(note).getByRole('link', { name: 'Cloudflare privacy policy' })).toHaveTextContent(/^Cloudflare$/);
  });

  it('puts the notice right after Start test, with nothing to press between them', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    const start = screen.getByRole('button', { name: 'Start test' });
    const note = screen.getByRole('note');
    const pressable = Array.from(document.querySelectorAll('button, a, [role="switch"]'));
    const next = pressable[pressable.indexOf(start) + 1];
    expect(start.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note).toContainElement(next instanceof HTMLElement ? next : null);
  });

  it('names the test card with a heading for readers, so About this test does not skip a level', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Run the test' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'About this test' })).toBeInTheDocument();
  });

  it('shows no results, no verdict and no other location', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    expect(document.querySelector('[data-slot="result-board"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy result' })).not.toBeInTheDocument();
    expect(screen.queryByText('Test another location')).not.toBeInTheDocument();
  });

  it('asks for no country: Start test runs the default run with the far test on', () => {
    const speed = fakeSpeed();
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Nearby only' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }));
    expect(speed.start).toHaveBeenCalledWith({ skipAbroad: false });
  });

  it('starts with the Nearby only switch kept on the device', () => {
    window.localStorage.setItem(CHOICES_STORAGE_KEY, JSON.stringify({ country: 'JP', skipAbroad: true }));
    const speed = fakeSpeed();
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.getByRole('switch', { name: 'Nearby only' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }));
    expect(speed.start).toHaveBeenCalledWith({ skipAbroad: true });
  });

  it('keeps the skip switch on the device when it is changed', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Nearby only' }));
    expect(JSON.parse(window.localStorage.getItem(CHOICES_STORAGE_KEY) ?? '{}')).toEqual({ country: 'DE', skipAbroad: true });
  });
});

describe('SpeedTestPage while it runs', () => {
  const running = () =>
    fakeSpeed({
      status: 'running',
      step: 'abroad-upload',
      progress: 0.5,
      nearby: finishedNearby(),
      abroad: result('running', { place: { city: 'Berlin', country: 'DE' }, downloadMbps: 70, uploadMbps: 3.9 }),
    });

  it('names the step with its server and shows the progress bar', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Germany: upload$/);
    expect(screen.getByRole('progressbar', { name: 'Test progress' })).toHaveAttribute('aria-valuenow', '50');
  });

  it('shows the live figure in the middle of the dial, named, with its unit and the server under it', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    const gauge = document.querySelector('[data-slot="speed-gauge"]');
    expect(gauge).toHaveTextContent('Upload3.9Mbps');
    expect(gauge?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(gauge?.nextElementSibling).toHaveTextContent('GermanyBerlin');
  });

  it('turns Start into Stop, which asks to stop', () => {
    const speed = running();
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(speed.stop).toHaveBeenCalledTimes(1);
  });

  it('hides the notice and its links, and keeps the progress', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'M-Lab privacy policy' })).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('offers no switch, no Test again and no other location while the default run runs', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Test again' })).not.toBeInTheDocument();
    expect(screen.queryByText('Test another location')).not.toBeInTheDocument();
  });

  it('shows both servers as rows of one board above the dial', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((head) => head.textContent)).toEqual(['Nearby', 'Germany', 'About this test']);
    const board = document.querySelector('[data-slot="result-board"]');
    const gauge = document.querySelector('[data-slot="speed-gauge"]');
    expect(board?.compareDocumentPosition(gauge as Node) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows no verdict while running', () => {
    renderPage(<SpeedTestPage speed={running()} />);
    expect(screen.queryByRole('button', { name: 'Copy result' })).not.toBeInTheDocument();
  });

  it('says each figure once its step ends, not every reading', () => {
    const run = { status: 'running' as const, progress: 0.2, abroad: result('waiting') };
    const view = renderPage(
      <SpeedTestPage speed={fakeSpeed({ ...run, step: 'nearby-download', nearby: result('running', { downloadMbps: 4.2 }) })} />,
    );
    const said = () => document.querySelector('[aria-live="polite"]')?.textContent;
    expect(said()).toBe('');
    view.rerender(<SpeedTestPage speed={fakeSpeed({ ...run, step: 'nearby-download', nearby: result('running', { downloadMbps: 5 }) })} />);
    expect(said()).toBe('');
    view.rerender(<SpeedTestPage speed={fakeSpeed({ ...run, step: 'nearby-upload', nearby: result('running', { downloadMbps: 5.1 }) })} />);
    expect(said()).toBe('Nearby: download, 5.1 Mbps');
  });
});

describe('SpeedTestPage after a run', () => {
  it('drops the notice after a finished run, and offers Test again with the Nearby only switch', () => {
    const speed = fakeSpeed({ status: 'finished', nearby: finishedNearby(), abroad: finishedAbroad() });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Nearby only' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Test again' }));
    expect(speed.start).toHaveBeenCalledWith({ skipAbroad: false });
  });

  it('drops the notice after a stopped run and offers Test again', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed({ status: 'stopped', nearby: finishedNearby(), abroad: result('stopped') })} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Test again' })).toBeInTheDocument();
  });

  it('shows Stopped for the number that was not reached and keeps the finished one', () => {
    const speed = fakeSpeed({
      status: 'stopped',
      nearby: finishedNearby({ downloadMbps: 91.2 }),
      abroad: result('stopped', { place: null }),
    });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.getByText('91.2')).toBeInTheDocument();
    expect(screen.getAllByText('Stopped').length).toBeGreaterThan(1);
  });

  it('shows the verdict when both finished', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed({ status: 'finished', nearby: finishedNearby(), abroad: finishedAbroad() })} />);
    expect(screen.getByText('Speed abroad vs nearby')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('says the verdict needs both results when one failed, with the failure under the board', () => {
    const speed = fakeSpeed({ status: 'finished', nearby: finishedNearby(), abroad: result('failed', { reason: 'no-server' }) });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.getByText('No comparison: both tests must finish.')).toBeInTheDocument();
    expect(screen.getByText('No test server in Germany right now. Pick another country.')).toBeInTheDocument();
  });

  it('shows the Germany row as skipped, and offers no other location, when the visitor chose Nearby only', () => {
    const speed = fakeSpeed({ status: 'finished', nearby: finishedNearby(), abroad: result('skipped') });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(heads()[1]).toBe('GermanySkipped');
    expect(screen.queryByText('Test another location')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('heads the far row with the Arabic country name on an Arabic page', () => {
    const speed = fakeSpeed({
      status: 'finished',
      nearby: finishedNearby(),
      abroad: finishedAbroad({ place: { city: 'Paris', country: 'FR' } }),
    });
    renderPage(<SpeedTestPage speed={speed} />, 'ar');
    expect(heads()[1]).toMatch(/^فرنساParis/);
  });
});

describe('SpeedTestPage, another location', () => {
  const finished = (fields: Partial<SpeedRun> = {}) =>
    fakeSpeed({
      status: 'finished',
      nearby: finishedNearby({ downloadMbps: 100 }),
      abroad: finishedAbroad({ downloadMbps: 70 }),
      ...fields,
    });

  it('offers another location under the results once the default run has ended, starting at Germany', () => {
    const speed = finished();
    renderPage(<SpeedTestPage speed={speed} />);
    const country = screen.getByRole('combobox', { name: 'Test another location' });
    expect(country).toHaveTextContent('Germany');
    const board = document.querySelector('[data-slot="result-board"]');
    expect(board?.compareDocumentPosition(country) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(speed.startExtra).toHaveBeenCalledWith('DE');
    expect(speed.start).not.toHaveBeenCalled();
  });

  it('starts at the last chosen country kept on the device', () => {
    window.localStorage.setItem(CHOICES_STORAGE_KEY, JSON.stringify({ country: 'JP', skipAbroad: false }));
    const speed = finished();
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Japan');
    fireEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(speed.startExtra).toHaveBeenCalledWith('JP');
  });

  it('offers it after a stopped run too', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed({ status: 'stopped', nearby: finishedNearby(), abroad: result('stopped') })} />);
    expect(screen.getByRole('combobox', { name: 'Test another location' })).toBeEnabled();
  });

  it('shows the country in Arabic names on an Arabic page', () => {
    renderPage(<SpeedTestPage speed={finished()} />, 'ar');
    expect(screen.getByRole('combobox')).toHaveTextContent('ألمانيا');
  });

  it('locks the choice and its button while an extra location runs, which Stop can end', () => {
    const speed = finished({
      status: 'running',
      step: 'abroad-download',
      extraCountry: 'FR',
      extras: [{ country: 'FR', result: result('running', { downloadMbps: 20 }) }],
    });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Test' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(/^France: download$/);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(speed.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the comparison on Germany while an extra location runs', () => {
    renderPage(
      <SpeedTestPage
        speed={finished({
          status: 'running',
          step: 'abroad-locate',
          extraCountry: 'FR',
          extras: [{ country: 'FR', result: result('running') }],
        })}
      />,
    );
    expect(screen.getByText('Speed abroad vs nearby')).toBeInTheDocument();
    expect(allByWholeText('70%')).not.toHaveLength(0);
  });

  it('hides the verdict while Germany is measured again', () => {
    renderPage(
      <SpeedTestPage speed={finished({ status: 'running', step: 'abroad-locate', extraCountry: 'DE', abroad: result('running') })} />,
    );
    expect(screen.queryByText('Speed abroad vs nearby')).not.toBeInTheDocument();
  });

  it('adds each extra location as one more row with its share of the nearby speed and no grade', () => {
    const speed = finished({
      extraCountry: 'FR',
      extras: [{ country: 'FR', result: finishedAbroad({ place: { city: 'Paris', country: 'FR' }, downloadMbps: 50 }) }],
    });
    renderPage(<SpeedTestPage speed={speed} />);
    expect(heads()).toHaveLength(3);
    expect(heads()[2]).toMatch(/^FranceParis/);
    expect(heads()[2]).toContain('50% of nearby');
    expect(heads()[1]).not.toContain('of nearby');
    expect(screen.getAllByText('Good')).toHaveLength(1);
    expect(allByWholeText('70%')).not.toHaveLength(0);
  });
});

describe('SpeedTestPage About this test', () => {
  it('is folded until opened', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    expect(screen.queryByText('Credits')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'About this test' }));
    expect(screen.getByText('Credits')).toBeInTheDocument();
  });

  it('says what each number means', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    fireEvent.click(screen.getByRole('button', { name: 'About this test' }));
    expect(screen.getByText('What each number means')).toBeInTheDocument();
    for (const help of [
      /How fast data reaches you/,
      /How fast data leaves you/,
      /How long a message takes/,
      /How much the delay changes/,
    ]) {
      expect(screen.getByText(help)).toBeInTheDocument();
    }
    expect(screen.getByText(/closest figure to loss that M-Lab reports/)).toBeInTheDocument();
  });

  it('credits both libraries with their licences, linked to their repositories', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed()} />);
    fireEvent.click(screen.getByRole('button', { name: 'About this test' }));
    expect(screen.getByText(/@cloudflare\/speedtest by Cloudflare, under the MIT licence/)).toBeInTheDocument();
    expect(screen.getByText(/@m-lab\/ndt7 by Measurement Lab, under the Apache-2.0 licence/)).toBeInTheDocument();
    expectNewTabLink(screen.getByRole('link', { name: '@cloudflare/speedtest on GitHub' }), CLOUDFLARE_LIBRARY_URL);
    expectNewTabLink(screen.getByRole('link', { name: '@m-lab/ndt7 on GitHub' }), MLAB_LIBRARY_URL);
  });

  it('says who receives what, with the data use, the Cloudflare and M-Lab facts and both privacy links', () => {
    renderPage(<SpeedTestPage speed={fakeSpeed({ status: 'finished', nearby: finishedNearby(), abroad: finishedAbroad() })} />);
    fireEvent.click(screen.getByRole('button', { name: 'About this test' }));
    const section = screen.getByText('Who receives what').parentElement;
    expect(section).not.toBeNull();
    if (section === null) return;
    expect(within(section).getByText(/up to several hundred megabytes/)).toBeInTheDocument();
    expect(
      within(section).getByText("The nearby test runs against Cloudflare's servers, which see your IP address like any site you visit."),
    ).toBeInTheDocument();
    expect(within(section).getByText(/M-Lab publishes the result of the abroad test together with your IP address/)).toBeInTheDocument();
    expectNewTabLink(within(section).getByRole('link', { name: 'M-Lab privacy policy' }), MLAB_PRIVACY_URL);
    expectNewTabLink(within(section).getByRole('link', { name: 'Cloudflare privacy policy' }), CLOUDFLARE_PRIVACY_URL);
  });
});
