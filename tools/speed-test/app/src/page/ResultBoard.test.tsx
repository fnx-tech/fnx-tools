import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ExtraResult, SpeedResult } from '../speed/runState';
import { finishedAbroad, finishedNearby, renderPage, result } from './pageTestHelpers';
import { ResultBoard } from './ResultBoard';
import type { LiveTarget } from './resultFigures';

function show(
  nearby: SpeedResult,
  abroad: SpeedResult,
  { language = 'en', live = null, extras = [] }: { language?: string; live?: LiveTarget | null; extras?: ExtraResult[] } = {},
) {
  renderPage(<ResultBoard run={{ nearby, abroad, extras }} live={live} />, language);
}

/** The row headed `name`: the text of each of its three figures, download first, each led by its spoken label. */
function row(name: string) {
  const group = screen.getByRole('heading', { level: 3, name }).closest('[data-slot="result-row"]');
  if (group === null) throw new Error(`No row ${name}`);
  return Array.from(group.querySelectorAll('dl > div')).map((cell) => cell.textContent);
}

function heads() {
  return Array.from(document.querySelectorAll('[data-slot="result-head"]')).map((head) => head.textContent);
}

/** The small figures under each name: jitter nearby, data sent again abroad. */
function ownCells() {
  return Array.from(document.querySelectorAll('[data-slot="result-extra"]')).map((cell) => cell.textContent);
}

/** Two readings for each direction, enough to draw a graph. */
const READINGS = {
  downloadSamples: [
    { seconds: 0, mbps: 10 },
    { seconds: 1, mbps: 20 },
  ],
  uploadSamples: [
    { seconds: 0, mbps: 5 },
    { seconds: 1, mbps: 6 },
  ],
};

beforeEach(() => window.localStorage.clear());

describe('ResultBoard messages', () => {
  it('says "You are offline." when the press found no internet', () => {
    show(result('failed', { reason: 'offline' }), result('waiting'));
    expect(screen.getByText('You are offline.')).toBeInTheDocument();
  });

  it('says Cloudflare could not be reached, under the Nearby title', () => {
    show(result('failed', { reason: 'unreachable' }), result('waiting'));
    const alert = screen.getByText(/Could not reach Cloudflare/).closest('[role="alert"], [data-slot="alert"]');
    expect(alert).toHaveTextContent(/^Nearby/);
  });

  it('says the abroad server could not be reached, under the country', () => {
    show(finishedNearby(), result('failed', { reason: 'unreachable' }));
    expect(screen.getByText('Could not reach the test server.')).toBeInTheDocument();
  });

  it('names the country when no test server answers', () => {
    show(finishedNearby(), result('failed', { reason: 'no-server' }));
    expect(screen.getByText('No test server in Germany right now. Pick another country.')).toBeInTheDocument();
  });

  it('names the extra country when it has no test server, and only for that row', () => {
    show(finishedNearby(), finishedAbroad(), { extras: [{ country: 'ZA', result: result('failed', { reason: 'no-server' }) }] });
    const alert = screen
      .getByText('No test server in South Africa right now. Pick another country.')
      .closest('[role="alert"], [data-slot="alert"]');
    expect(alert).toHaveTextContent(/^South Africa/);
    expect(heads()[2]).toBe('South AfricaFailed');
    expect(heads()[1]).toMatch(/^GermanyBerlin/);
  });

  it('says the test servers are busy', () => {
    show(finishedNearby(), result('failed', { reason: 'busy' }));
    expect(screen.getByText('The test servers are busy. Try again in a few minutes.')).toBeInTheDocument();
  });

  it('says the browser cannot run the test', () => {
    show(finishedNearby(), result('failed', { reason: 'unsupported' }));
    expect(screen.getByText('This browser cannot run this test.')).toBeInTheDocument();
  });

  it('keeps finished numbers and says "Did not finish" for the rest when the connection drops', () => {
    show(result('failed', { reason: 'interrupted', downloadMbps: 88.4 }), result('waiting'));
    expect(screen.getByText(/connection dropped/)).toBeInTheDocument();
    expect(row('Nearby')[0]).toBe('Download Mbps88.4');
    expect(row('Nearby')[1]).toBe('Upload Mbps—Did not finish');
  });

  it('treats a test over its limit as not finished', () => {
    show(finishedNearby(), result('failed', { reason: 'timeout', downloadMbps: 12 }));
    expect(screen.getByText(/Took too long/)).toBeInTheDocument();
    expect(row('Germany')[1]).toBe('Upload Mbps—Did not finish');
  });

  it('marks a failed row as Failed and shows no message for a row that did not fail', () => {
    show(finishedNearby(), result('failed', { reason: 'busy' }));
    expect(heads()[1]).toBe('GermanyFailed');
    expect(screen.getAllByText(/busy/)).toHaveLength(1);
  });
});

describe('ResultBoard figures', () => {
  it('shows each label once, with its unit under it, above the rows', () => {
    show(finishedNearby(), finishedAbroad());
    const labels = document.querySelector('[data-slot="result-labels"]');
    expect(labels).toHaveAttribute('aria-hidden', 'true');
    expect(labels).toHaveTextContent('DownloadMbpsUploadMbpsDelayms');
    for (const label of ['Download', 'Upload', 'Delay']) expect(screen.getAllByText(label)).toHaveLength(1);
  });

  it('gives each server a row: nearby first, then Germany, each figure with its spoken label and unit', () => {
    show(finishedNearby({ downloadMbps: 412.6 }), finishedAbroad());
    expect(row('Nearby')).toEqual(['Download Mbps413', 'Upload Mbps40.0', 'Delay ms12']);
    expect(row('Germany')).toEqual(['Download Mbps70.0', 'Upload Mbps20.0', 'Delay ms60']);
  });

  it('adds each extra location as a row after Germany, in the order given', () => {
    show(finishedNearby(), finishedAbroad(), {
      extras: [
        { country: 'FR', result: finishedAbroad({ place: { city: 'Paris', country: 'FR' } }) },
        { country: 'JP', result: result('running') },
      ],
    });
    expect(screen.getAllByRole('heading', { level: 3 }).map((head) => head.textContent)).toEqual(['Nearby', 'Germany', 'France', 'Japan']);
    expect(heads()[3]).toBe('JapanRunningData sent again —Measuring');
  });

  it('gives an extra location its share of the nearby download, and Germany none', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 70 }), {
      extras: [{ country: 'FR', result: finishedAbroad({ downloadMbps: 42 }) }],
    });
    const shares = Array.from(document.querySelectorAll('[data-slot="result-share"]')).map((cell) => cell.textContent);
    expect(shares).toEqual(['42% of nearby']);
  });

  it('gives no share while the extra location or nearby is not finished', () => {
    show(finishedNearby(), finishedAbroad(), { extras: [{ country: 'FR', result: result('stopped', { downloadMbps: 42 }) }] });
    expect(document.querySelector('[data-slot="result-share"]')).toBeNull();
  });

  it('draws the download largest, upload and delay next, and the own figures small', () => {
    show(finishedNearby(), finishedAbroad());
    expect(screen.getByText('100')).toHaveClass('text-fluid-4xl');
    expect(screen.getByText('40.0')).toHaveClass('text-fluid-2xl');
    expect(screen.getByText('12')).toHaveClass('text-fluid-2xl');
    expect(document.querySelector('[data-slot="result-extra"]')).toHaveClass('text-xs');
  });

  it('draws the figure being measured in the brand colour, and only that one', () => {
    show(result('running', { downloadMbps: 4.8 }), result('waiting'), { live: { rowId: 'nearby', figure: 'download' } });
    expect(screen.getByText('4.8')).toHaveClass('text-primary-text');
    show(finishedNearby(), finishedAbroad(), { live: { rowId: 'DE', figure: 'upload' } });
    expect(screen.getByText('20.0')).toHaveClass('text-primary-text');
    expect(screen.getByText('70.0')).not.toHaveClass('text-primary-text');
  });

  it('draws the extra location being measured in the brand colour, not Germany', () => {
    show(finishedNearby(), finishedAbroad({ downloadMbps: 70 }), {
      live: { rowId: 'FR', figure: 'download' },
      extras: [{ country: 'FR', result: result('running', { downloadMbps: 33.3 }) }],
    });
    expect(screen.getByText('33.3')).toHaveClass('text-primary-text');
    expect(screen.getByText('70.0')).not.toHaveClass('text-primary-text');
  });

  it('shows jitter under nearby and data sent again under abroad, and no packet loss', () => {
    show(finishedNearby(), finishedAbroad({ resentPercent: 1.5 }));
    expect(ownCells()).toEqual(['Jitter 3 ms', 'Data sent again 1.5%']);
    expect(screen.queryByText('Packet loss')).not.toBeInTheDocument();
  });

  it('draws a graph under each download and upload number, hidden from screen readers', () => {
    show(finishedNearby(READINGS), finishedAbroad(READINGS));
    const graphs = document.querySelectorAll('[data-slot="speed-graph"]');
    expect(graphs).toHaveLength(4);
    for (const graph of graphs) expect(graph).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws no graph for a figure with fewer than two readings', () => {
    show(finishedNearby(READINGS), result('failed', { reason: 'no-server' }));
    expect(document.querySelectorAll('[data-slot="speed-graph"]')).toHaveLength(2);
  });

  it('draws no graphs while a test runs, so the board and the dial fit one screen', () => {
    renderPage(
      <ResultBoard run={{ nearby: finishedNearby(READINGS), abroad: result('running', READINGS), extras: [] }} live={null} compact />,
    );
    expect(document.querySelector('[data-slot="speed-graph"]')).toBeNull();
  });

  it('scales every download graph to the fastest test, so their heights compare', () => {
    const samples = (mbps: number) => [
      { seconds: 0, mbps },
      { seconds: 1, mbps },
    ];
    show(finishedNearby({ downloadSamples: samples(100) }), finishedAbroad({ downloadSamples: samples(50) }), {
      extras: [{ country: 'FR', result: finishedAbroad({ downloadSamples: samples(25) }) }],
    });
    const lines = Array.from(document.querySelectorAll('polyline')).map((line) =>
      Number((line.getAttribute('points') ?? '').split(' ')[0]?.split(',')[1]),
    );
    expect(lines).toEqual([2, 20, 29]);
  });

  it('says Stopped for a number that was not reached', () => {
    show(finishedNearby(), result('stopped', { downloadMbps: null }));
    expect(heads()[1]).toBe('GermanyStoppedData sent again —Stopped');
    expect(row('Germany')[0]).toBe('Download Mbps—Stopped');
  });

  it('says Measuring while a number is not in yet, and Waiting for the test that has not begun', () => {
    show(result('running'), result('waiting'));
    expect(row('Nearby')[0]).toBe('Download Mbps—Measuring');
    expect(row('Germany')[0]).toBe('Download Mbps—Waiting');
    expect(heads()).toEqual(['NearbyRunningJitter —Measuring', 'GermanyWaitingData sent again —Waiting']);
  });

  it('says Not measured for a figure a finished test did not give', () => {
    show(finishedNearby({ jitterMs: null }), finishedAbroad());
    expect(ownCells()[0]).toBe('Jitter —Not measured');
  });

  it('marks the Germany row Skipped, with no figures of its own, when the visitor chose Nearby only', () => {
    show(finishedNearby(), result('skipped'));
    expect(heads()[1]).toBe('GermanySkipped');
    expect(row('Germany')[0]).toBe('Download Mbps—Not measured');
  });

  it('shows the server place from the service', () => {
    show(finishedNearby(), finishedAbroad());
    expect(heads()).toEqual(['NearbyFrankfurt, GermanyJitter 3 ms', 'GermanyBerlinData sent again 0.5%']);
  });

  it('spells out a country code the list does not hold', () => {
    show(finishedNearby({ place: { city: 'Bucharest', country: 'RO' } }), finishedAbroad());
    expect(screen.getByText('Bucharest, Romania')).toBeInTheDocument();
  });

  it('heads the far row with the country the server reported', () => {
    show(finishedNearby(), finishedAbroad({ place: { city: 'Paris', country: 'FR' } }));
    expect(heads()[1]).toMatch(/^FranceParis/);
  });
});

describe('ResultBoard in Arabic', () => {
  it('shows Arabic country names in the head and the place', () => {
    show(finishedNearby(), result('finished', { place: { city: 'Frankfurt', country: 'DE' }, downloadMbps: 50 }), { language: 'ar' });
    expect(heads().map((head) => head?.split('إعادة')[0]?.split('تذبذب')[0])).toEqual(['القريبFrankfurt, ألمانيا', 'ألمانياFrankfurt']);
  });

  it('names the figures the way a telecom provider prints them', () => {
    show(finishedNearby(), finishedAbroad(), { language: 'ar' });
    const labels = document.querySelector('[data-slot="result-labels"]');
    for (const word of ['التنزيل', 'الرفع', 'زمن الاستجابة']) expect(labels).toHaveTextContent(word);
    expect(ownCells()).toEqual(['تذبذب الاستجابة 3 م.ث', 'إعادة الإرسال 0.5%']);
  });
});
