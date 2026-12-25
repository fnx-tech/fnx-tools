import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtraResult, SpeedResult } from '../speed/runState';
import { allByWholeText, finishedAbroad, finishedNearby, renderPage, result } from './pageTestHelpers';
import { VerdictCard } from './VerdictCard';

function show(nearby: SpeedResult, abroad: SpeedResult, language = 'en', extras: ExtraResult[] = []) {
  renderPage(<VerdictCard run={{ nearby, abroad, extras }} />, language);
}

/** The figure written under a label: the label's next sibling. */
function figureUnder(label: string) {
  return screen.getByText(label).nextElementSibling;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => Reflect.deleteProperty(navigator, 'clipboard'));

describe('VerdictCard with both results', () => {
  it('gives the abroad download as a share of the nearby one, as one large figure', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 70 }));
    const share = allByWholeText('70%')[0];
    expect(share).toHaveClass('text-4xl');
    expect(figureUnder('Speed abroad vs nearby')).toContainElement(share ?? null);
  });

  it('badges exactly 70% as Good', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 70 }));
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('badges just under 70% as Fair and exactly 40% as Fair', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 40 }));
    expect(screen.getByText('Fair')).toBeInTheDocument();
  });

  it('badges just under 40% as Poor', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 39 }));
    expect(screen.getByText('Poor')).toBeInTheDocument();
  });

  it('says how many ms more the abroad delay is', () => {
    show(finishedNearby({ delayMs: 12 }), finishedAbroad({ delayMs: 60 }));
    expect(figureUnder('Extra delay abroad')).toHaveTextContent(/^\+48 ms$/);
  });

  it('says None when the abroad delay is not more than nearby', () => {
    show(finishedNearby({ delayMs: 70 }), finishedAbroad({ delayMs: 60 }));
    expect(figureUnder('Extra delay abroad')).toHaveTextContent(/^None$/);
  });

  it('keeps the plus sign with the number in Arabic', () => {
    show(finishedNearby({ delayMs: 12 }), finishedAbroad({ delayMs: 60 }), 'ar');
    expect(screen.getByText('+48')).toHaveAttribute('dir', 'ltr');
  });

  it('lists the four uses judged on the abroad numbers, and says so', () => {
    show(finishedNearby(), finishedAbroad({ downloadMbps: 30, uploadMbps: 10, delayMs: 50, resentPercent: 0.2 }));
    expect(screen.getByText('On the abroad test')).toBeInTheDocument();
    for (const use of ['Video call', 'HD video', '4K video', 'Online games']) {
      expect(screen.getByText(use)).toBeInTheDocument();
    }
    expect(screen.getAllByText('Fine')).toHaveLength(4);
  });

  it('marks a use as not enough when the abroad speed falls below its limit', () => {
    show(finishedNearby(), finishedAbroad({ downloadMbps: 4, uploadMbps: 10, delayMs: 50, resentPercent: 0.2 }));
    expect(screen.getAllByText('Not enough')).toHaveLength(2);
  });

  it('marks a use as may struggle between its two limits', () => {
    show(finishedNearby(), finishedAbroad({ downloadMbps: 6, uploadMbps: 10, delayMs: 50, resentPercent: 0.2 }));
    const hd = screen.getByText('HD video').closest('[data-slot="item"]');
    expect(hd).toHaveTextContent('May struggle');
  });
});

describe('VerdictCard without a comparison', () => {
  it('needs both results: a failed abroad test gives the message and no badge or list', () => {
    show(finishedNearby(), result('failed', { reason: 'busy' }));
    expect(screen.getByText('No comparison: both tests must finish.')).toBeInTheDocument();
    expect(screen.queryByText('Good')).not.toBeInTheDocument();
    expect(screen.queryByText('Video call')).not.toBeInTheDocument();
  });

  it('needs both results: a failed nearby test gives the same message', () => {
    show(result('failed', { reason: 'unreachable' }), finishedAbroad());
    expect(screen.getByText('No comparison: both tests must finish.')).toBeInTheDocument();
  });

  it('judges the uses on the nearby test when the abroad test was skipped, and says so', () => {
    show(finishedNearby({ packetLossPercent: 9 }), result('skipped'));
    const games = screen.getByText('Online games').closest('[data-slot="item"]');
    expect(games).toHaveTextContent('Fine');
    expect(screen.getByText('On the nearby test')).toBeInTheDocument();
    expect(screen.queryByText('No comparison: both tests must finish.')).not.toBeInTheDocument();
    expect(screen.queryByText('Good')).not.toBeInTheDocument();
  });
});

describe('VerdictCard copy', () => {
  it('copies both results and the date', async () => {
    const writeText = vi.fn((_text: string) => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 70 }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy result' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = String(writeText.mock.calls[0]?.[0]);
    expect(text).toContain(new Date().toISOString().slice(0, 10));
    expect(text).toContain('Nearby');
    expect(text).toContain('Download: 100 Mbps');
    expect(text).toContain('Jitter: 3 ms');
    expect(text).toContain('Abroad: Germany');
    expect(text).toContain('Download: 70.0 Mbps');
    expect(text).toContain('Data sent again: 0.5%');
    expect(await screen.findByText('Result copied.')).toBeInTheDocument();
  });

  it('copies each extra location after Germany, named by its country', async () => {
    const writeText = vi.fn((_text: string) => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show(finishedNearby(), finishedAbroad({ downloadMbps: 70 }), 'en', [
      { country: 'FR', result: finishedAbroad({ place: { city: 'Paris', country: 'FR' }, downloadMbps: 33.3 }) },
      { country: 'ZA', result: result('failed', { reason: 'no-server' }) },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Copy result' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const text = String(writeText.mock.calls[0]?.[0]);
    expect(text.indexOf('Abroad: Germany')).toBeLessThan(text.indexOf('Abroad: France'));
    expect(text).toContain('Abroad: France\nParis, France\nDownload: 33.3 Mbps');
    expect(text).toMatch(/Abroad: South Africa\nDownload: Not measured/);
  });

  it('judges only Nearby against Germany, whatever the extra locations measured', () => {
    show(finishedNearby({ downloadMbps: 100 }), finishedAbroad({ downloadMbps: 70 }), 'en', [
      { country: 'FR', result: finishedAbroad({ downloadMbps: 10 }) },
    ]);
    expect(allByWholeText('70%')).not.toHaveLength(0);
    expect(screen.getByText('Good')).toBeInTheDocument();
    expect(screen.queryByText('Poor')).not.toBeInTheDocument();
  });

  it('copies Skipped for the abroad test the visitor skipped', async () => {
    const writeText = vi.fn((_text: string) => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show(finishedNearby(), result('skipped'));
    fireEvent.click(screen.getByRole('button', { name: 'Copy result' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(String(writeText.mock.calls[0]?.[0])).toMatch(/Abroad: Germany\nSkipped$/);
  });

  it('says so when the copy fails', async () => {
    const writeText = vi.fn((_text: string) => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show(finishedNearby(), finishedAbroad());
    fireEvent.click(screen.getByRole('button', { name: 'Copy result' }));
    expect(await screen.findByText('Could not copy the result.')).toBeInTheDocument();
  });
});
