import { FenixAppProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Cpu } from 'lucide-react';
import { lazy } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { folderWords } from '../../app/language/folderWords';
import { chooseLanguage, resetLanguage } from '../../app/language/languageStore';
import type { AutoCheckOutcome, TestDefinition, TestGroup } from '../../app/registry/testDefinition';
import { CHECK_TIMEOUT_MS, resetRun } from './checkRun';
import { DeviceCheckPage } from './DeviceCheckPage';
import { definition } from './definition';
import { deviceCheckWords } from './words';

function fakeTest(id: string, order: number, title: string, extra: Partial<TestDefinition> = {}): TestDefinition {
  return {
    id,
    order,
    icon: Cpu,
    titleKey: `${id}.title`,
    summaryKey: `${id}.summary`,
    words: folderWords({ [`${id}.title`]: title, [`${id}.summary`]: '' }, {}),
    Page: lazy(async () => ({ default: () => <p>{title} page</p> })),
    ...extra,
  };
}

function deferred() {
  let settle: (outcome: AutoCheckOutcome) => void = () => {};
  const promise = new Promise<AutoCheckOutcome>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

function renderCheck(tests: readonly TestDefinition[]) {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCheckPage tests={tests} />
    </FenixAppProvider>,
  );
}

/** The table row of a test, found by the link on its name. */
function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (row === null) throw new Error(`no row for ${name}`);
  return row;
}

function rowTexts(): string[] {
  return screen.getAllByRole('row').map((row) => row.textContent ?? '');
}

const GROUPS = ['Screen', 'Input', 'Sound and camera', 'Sensors and location', 'Device'];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetRun();
  window.sessionStorage.clear();
  window.localStorage.clear();
  Reflect.deleteProperty(navigator, 'userAgent');
  Reflect.deleteProperty(navigator, 'clipboard');
  resetLanguage();
});

describe('DeviceCheckPage', () => {
  it("gives its intro through the definition's introKey and does not draw it itself", () => {
    expect(definition.introKey).toBe('device-check.intro');
    const intro = deviceCheckWords('device-check.intro');
    expect(intro).not.toBe('device-check.intro');
    renderCheck([]);
    expect(screen.queryByText(intro)).not.toBeInTheDocument();
  });

  it('lists the groups in order, each test in registry order, and leaves out the device check itself', () => {
    renderCheck([
      fakeTest('battery', 13, 'Battery', { group: 'device' }),
      fakeTest('device-check', 0, 'Device check'),
      fakeTest('keyboard', 4, 'Keyboard', { group: 'input' }),
      fakeTest('screen-info', 1, 'Screen info', { group: 'screen' }),
      fakeTest('camera', 9, 'Camera', { group: 'sound-camera' }),
      fakeTest('microphone', 6, 'Microphone', { group: 'sound-camera' }),
      fakeTest('sensors', 11, 'Sensors', { group: 'sensors-location' }),
    ]);
    const texts = rowTexts().slice(1);
    const order = [
      'Screen',
      'Screen info',
      'Input',
      'Keyboard',
      'Sound and camera',
      'Microphone',
      'Camera',
      'Sensors and location',
      'Sensors',
      'Device',
      'Battery',
    ];
    const positions = order.map((label) =>
      texts.findIndex((text) => text.startsWith(label) && (label === 'Device' ? !text.startsWith('Device check') : true)),
    );
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(screen.queryByRole('link', { name: 'Device check' })).toBeNull();
    for (const name of GROUPS) expect(screen.getByText(name)).toBeInTheDocument();
  });

  it('puts a test with a group the page does not know in a last group', () => {
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'mystery' as TestGroup }),
      fakeTest('battery', 13, 'Battery', { group: 'device' }),
      fakeTest('beta', 2, 'Beta'),
    ]);
    const texts = rowTexts();
    const other = texts.findIndex((text) => text.startsWith('Other'));
    expect(other).toBeGreaterThan(texts.findIndex((text) => text.startsWith('Battery')));
    expect(texts.findIndex((text) => text.startsWith('Alpha'))).toBeGreaterThan(other);
    expect(texts.findIndex((text) => text.startsWith('Beta'))).toBeGreaterThan(other);
  });

  it('collapses a group and opens it again', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' }), fakeTest('beta', 2, 'Beta', { group: 'input' })]);
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Screen'));
    expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Beta' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Screen'));
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument();
  });

  it('ticks every test at first except stuck pixel fixer', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' }), fakeTest('stuck-pixel', 2, 'Stuck pixel fixer', { group: 'screen' })]);
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Stuck pixel fixer' })).not.toBeChecked();
    expect(within(rowOf('Stuck pixel fixer')).getByText('Skipped')).toBeInTheDocument();
  });

  it('draws a ticked row as an ordinary row, not as a selected one', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' })]);
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
    const row = rowOf('Alpha');
    expect(row).not.toHaveAttribute('data-selected');
    expect(row).not.toHaveAttribute('aria-selected', 'true');
  });

  it('ticks and unticks every test from the header box', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' }), fakeTest('beta', 2, 'Beta', { group: 'input' })]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Test' }));
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Test' }));
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).toBeChecked();
  });

  it('runs the ticked automatic checks together and shows the bar only while they run', async () => {
    const first = deferred();
    const second = deferred();
    const autoFirst = vi.fn(() => first.promise);
    const autoSecond = vi.fn(() => second.promise);
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: autoFirst }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: autoSecond }),
    ]);
    expect(autoFirst).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    expect(autoFirst).toHaveBeenCalledTimes(1);
    expect(autoSecond).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Run checks' })).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 checks done')).toHaveAttribute('role', 'status');

    await act(async () => first.settle({ result: 'works' }));
    expect(screen.getByText('1 of 2 checks done')).toHaveAttribute('role', 'status');
    await act(async () => second.settle({ result: 'works' }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Run again' })).toBeEnabled();
  });

  it('shows each automatic result with its reading', async () => {
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: async () => ({ result: 'works', reading: '1920 × 1080' }) }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: async () => ({ result: 'permission-refused' }) }),
      fakeTest('gamma', 3, 'Gamma', { group: 'screen', autoCheck: async () => ({ result: 'not-supported' }) }),
      fakeTest('delta', 4, 'Delta', { group: 'screen', autoCheck: async () => ({ result: 'does-not-work' }) }),
      fakeTest('epsilon', 5, 'Epsilon', { group: 'screen', autoCheck: async () => ({ result: 'seen' }) }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    expect(within(rowOf('Alpha')).getByText('Works')).toBeInTheDocument();
    expect(within(rowOf('Alpha')).getByText('1920 × 1080')).toBeInTheDocument();
    expect(within(rowOf('Beta')).getByText('Permission refused')).toBeInTheDocument();
    expect(within(rowOf('Gamma')).getByText('Not supported')).toBeInTheDocument();
    expect(within(rowOf('Delta')).getByText("Doesn't work")).toBeInTheDocument();
    expect(within(rowOf('Epsilon')).getByText('Seen')).toBeInTheDocument();
  });

  it("reads a check that throws as Doesn't work", async () => {
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', {
        group: 'screen',
        autoCheck: async () => {
          throw new Error('broken');
        },
      }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    expect(within(rowOf('Alpha')).getByText("Doesn't work")).toBeInTheDocument();
  });

  it('skips unticked tests when running and reads them Skipped', async () => {
    const skipped = vi.fn(async (): Promise<AutoCheckOutcome> => ({ result: 'works' }));
    const ran = vi.fn(async (): Promise<AutoCheckOutcome> => ({ result: 'works' }));
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: skipped }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: ran }),
    ]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Alpha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    expect(skipped).not.toHaveBeenCalled();
    expect(ran).toHaveBeenCalledTimes(1);
    expect(within(rowOf('Alpha')).getByText('Skipped')).toBeInTheDocument();
    expect(within(rowOf('Beta')).getByText('Works')).toBeInTheDocument();
  });

  it('starts a person-only row as Needs you with a link to its test, and takes Works and Not working', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' })]);
    const row = rowOf('Alpha');
    expect(within(row).getByText('Needs you')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Open test: Alpha' })).toHaveAttribute('href', expect.stringContaining('alpha'));

    fireEvent.click(within(row).getByRole('radio', { name: 'Works' }));
    expect(within(rowOf('Alpha')).queryByText('Needs you')).toBeNull();
    expect(within(rowOf('Alpha')).getAllByText('Works').length).toBeGreaterThan(0);
    fireEvent.click(within(rowOf('Alpha')).getByRole('radio', { name: "Doesn't work" }));
    expect(within(rowOf('Alpha')).getAllByText("Doesn't work").length).toBeGreaterThan(0);
  });

  it('offers no Works choice on an automatic row', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: async () => ({ result: 'works' }) })]);
    expect(within(rowOf('Alpha')).queryByRole('radio')).toBeNull();
  });

  it('keeps answers, results, ticks and notes when the page is left and opened again', async () => {
    const tests = [
      fakeTest('alpha', 1, 'Alpha', { group: 'input' }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: async () => ({ result: 'works', reading: '5 m' }) }),
      fakeTest('gamma', 3, 'Gamma', { group: 'screen' }),
    ];
    const view = renderCheck(tests);
    fireEvent.click(within(rowOf('Alpha')).getByRole('radio', { name: 'Works' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note: Alpha' }), { target: { value: 'loud' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Gamma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    view.unmount();

    renderCheck(tests);
    expect(screen.getByRole('textbox', { name: 'Note: Alpha' })).toHaveValue('loud');
    expect(within(rowOf('Alpha')).getAllByText('Works').length).toBeGreaterThan(0);
    expect(within(rowOf('Beta')).getByText('Works')).toBeInTheDocument();
    expect(within(rowOf('Beta')).getByText('5 m')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Gamma' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Run again' })).toBeInTheDocument();
  });

  it('keeps the check when a language change draws the page anew', () => {
    const tests = [fakeTest('alpha', 1, 'Alpha', { group: 'input' })];
    renderCheck(tests);
    fireEvent.change(screen.getByRole('textbox', { name: 'Note: Alpha' }), { target: { value: 'loud' } });
    cleanup();
    act(() => chooseLanguage('ar'));
    renderCheck(tests);
    expect(screen.getByRole('textbox', { name: 'ملاحظة: Alpha' })).toHaveValue('loud');
  });

  it('keeps the run and its later results when a language change draws the page anew mid-run', async () => {
    const first = deferred();
    const second = deferred();
    const tests = [
      fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: () => first.promise }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: () => second.promise }),
    ];
    renderCheck(tests);
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await act(async () => first.settle({ result: 'works', reading: '5 m' }));
    cleanup();
    act(() => chooseLanguage('ar'));
    renderCheck(tests);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(within(rowOf('Alpha')).getByText('5 m')).toBeInTheDocument();
    await act(async () => second.settle({ result: 'works', reading: '7 m' }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(within(rowOf('Beta')).getByText('7 m')).toBeInTheDocument();
  });

  it('keeps Run checks in the card that holds the table, with the progress under it while running', async () => {
    const pending = deferred();
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: () => pending.promise })]);
    const card = screen.getByRole('button', { name: 'Run checks' }).closest('[data-slot="card"]');
    expect(card).not.toBeNull();
    expect(card).toContainElement(screen.getByRole('table'));
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    expect(card).toContainElement(screen.getByRole('progressbar'));
    await act(async () => pending.settle({ result: 'works' }));
    expect(card).toContainElement(screen.getByRole('button', { name: 'Run again' }));
  });

  it('gives the note column room to type in on a narrow screen', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: async () => ({ result: 'works' }) })]);
    expect(screen.getByRole('columnheader', { name: 'Note' })).toHaveClass('min-w-40');
  });

  it('hides the Result and Note column heads on a narrow screen and stacks the row cells', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' })]);
    expect(screen.getByRole('columnheader', { name: 'Note' })).toHaveClass('max-sm:hidden');
    expect(screen.getByRole('columnheader', { name: 'Result' })).toHaveClass('max-sm:hidden');
    const row = rowOf('Alpha');
    expect(row).toHaveClass('max-sm:block');
    for (const cell of within(row).getAllByRole('cell')) expect(cell).toHaveClass('max-sm:block');
  });

  it('has each control of a row once: the choice, the open link, the note field and the tick box', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' })]);
    const row = rowOf('Alpha');
    expect(within(row).getAllByRole('radio')).toHaveLength(2);
    expect(within(row).getAllByRole('radio', { name: 'Works' })).toHaveLength(1);
    expect(within(row).getAllByRole('radio', { name: "Doesn't work" })).toHaveLength(1);
    expect(within(row).getAllByRole('link', { name: 'Open test: Alpha' })).toHaveLength(1);
    expect(within(row).getAllByRole('textbox', { name: 'Note: Alpha' })).toHaveLength(1);
    expect(within(row).getAllByRole('checkbox')).toHaveLength(1);
  });

  describe('the quick try on a row', () => {
    const tryOf = (run: () => boolean, stop?: () => void) => ({ labelKey: 'alpha.try', run, stop });
    const tryWords = { 'alpha.title': 'Alpha', 'alpha.summary': '', 'alpha.try': 'Buzz now' };
    const tryTest = (extra: Partial<TestDefinition>) =>
      fakeTest('alpha', 1, 'Alpha', { group: 'input', words: folderWords(tryWords, {}), ...extra });

    it('shows the button with the test own label and calls run on a press', () => {
      const run = vi.fn(() => true);
      renderCheck([tryTest({ tryNow: tryOf(run) })]);
      fireEvent.click(within(rowOf('Alpha')).getByRole('button', { name: 'Buzz now' }));
      expect(run).toHaveBeenCalledTimes(1);
    });

    it('shows the refused line when run returns false and none when it returns true', () => {
      let accepted = false;
      renderCheck([tryTest({ tryNow: tryOf(() => accepted) })]);
      const refused = 'The browser did not do it. Open the test for the reasons.';
      expect(within(rowOf('Alpha')).queryByText(refused)).toBeNull();
      fireEvent.click(within(rowOf('Alpha')).getByRole('button', { name: 'Buzz now' }));
      expect(within(rowOf('Alpha')).getByText(refused)).toHaveAttribute('role', 'status');
      accepted = true;
      fireEvent.click(within(rowOf('Alpha')).getByRole('button', { name: 'Buzz now' }));
      expect(within(rowOf('Alpha')).queryByText(refused)).toBeNull();
    });

    it('offers no button without tryNow, on an unticked row or on an automatic test', () => {
      renderCheck([
        fakeTest('alpha', 1, 'Alpha', { group: 'input' }),
        fakeTest('beta', 2, 'Beta', {
          group: 'input',
          words: folderWords({ 'beta.title': 'Beta', 'alpha.try': 'Buzz now' }, {}),
          tryNow: tryOf(() => true),
        }),
        fakeTest('gamma', 3, 'Gamma', {
          group: 'input',
          words: folderWords({ 'gamma.title': 'Gamma', 'alpha.try': 'Buzz now' }, {}),
          autoCheck: async () => ({ result: 'works' }),
          tryNow: tryOf(() => true),
        }),
      ]);
      expect(within(rowOf('Alpha')).queryByRole('button', { name: 'Buzz now' })).toBeNull();
      expect(within(rowOf('Gamma')).queryByRole('button', { name: 'Buzz now' })).toBeNull();
      expect(within(rowOf('Beta')).getByRole('button', { name: 'Buzz now' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Beta' }));
      expect(within(rowOf('Beta')).queryByRole('button', { name: 'Buzz now' })).toBeNull();
    });

    it('calls stop when the page is left', () => {
      const stop = vi.fn();
      const view = renderCheck([tryTest({ tryNow: tryOf(() => true, stop) })]);
      expect(stop).not.toHaveBeenCalled();
      view.unmount();
      expect(stop).toHaveBeenCalled();
    });
  });

  describe('a check that never answers', () => {
    it(`settles as not working after ${CHECK_TIMEOUT_MS / 1000} seconds with a reading, and frees Run checks`, async () => {
      vi.useFakeTimers();
      renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: () => new Promise<AutoCheckOutcome>(() => {}) })]);
      fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
      await act(async () => vi.advanceTimersByTime(CHECK_TIMEOUT_MS - 1));
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTime(1));
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(screen.getByRole('button', { name: 'Run again' })).toBeEnabled();
      expect(within(rowOf('Alpha')).getByText("Doesn't work")).toBeInTheDocument();
      expect(within(rowOf('Alpha')).getByText('No answer in time')).toBeInTheDocument();
    });

    it('ignores an answer that comes after the time ran out', async () => {
      vi.useFakeTimers();
      const late = deferred();
      renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: () => late.promise })]);
      fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
      await act(async () => vi.advanceTimersByTime(CHECK_TIMEOUT_MS));
      await act(async () => late.settle({ result: 'works', reading: 'late' }));
      expect(within(rowOf('Alpha')).getByText("Doesn't work")).toBeInTheDocument();
      expect(within(rowOf('Alpha')).queryByText('late')).toBeNull();
    });

    it('keeps the answer of a check that settles in time and adds no timeout reading later', async () => {
      vi.useFakeTimers();
      renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: async () => ({ result: 'works', reading: '5 m' }) })]);
      fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
      await act(async () => vi.advanceTimersByTimeAsync(0));
      await act(async () => vi.advanceTimersByTime(CHECK_TIMEOUT_MS * 2));
      expect(within(rowOf('Alpha')).getByText('Works')).toBeInTheDocument();
      expect(within(rowOf('Alpha')).queryByText('No answer in time')).toBeNull();
    });

    it('lets the other checks finish, and shows the Arabic reading in Arabic', async () => {
      vi.useFakeTimers();
      chooseLanguage('ar');
      renderCheck([
        fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: () => new Promise<AutoCheckOutcome>(() => {}) }),
        fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: async () => ({ result: 'works', reading: '5 m' }) }),
      ]);
      fireEvent.click(screen.getByRole('button', { name: 'شغّل الفحوصات' }));
      await act(async () => vi.advanceTimersByTimeAsync(0));
      await act(async () => vi.advanceTimersByTime(CHECK_TIMEOUT_MS));
      expect(within(rowOf('Alpha')).getByText('لم يصل ردّ في الوقت المحدد')).toBeInTheDocument();
      expect(within(rowOf('Beta')).getByText('5 m')).toBeInTheDocument();
    });
  });

  it('runs the other checks when one throws before it returns a promise', async () => {
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', {
        group: 'screen',
        autoCheck: () => {
          throw new Error('broken');
        },
      }),
      fakeTest('beta', 2, 'Beta', { group: 'screen', autoCheck: async () => ({ result: 'works' }) }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    expect(within(rowOf('Alpha')).getByText("Doesn't work")).toBeInTheDocument();
    expect(within(rowOf('Beta')).getByText('Works')).toBeInTheDocument();
  });

  it('ticks a test the saved check never saw, and leaves a test the visitor unticked unticked', () => {
    window.sessionStorage.setItem(
      'device-tests.device-check',
      JSON.stringify({ ticked: ['alpha'], offered: ['alpha', 'beta'], results: {}, notes: {}, ran: false }),
    );
    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'screen' }),
      fakeTest('beta', 2, 'Beta', { group: 'screen' }),
      fakeTest('gamma', 3, 'Gamma', { group: 'screen' }),
    ]);
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Gamma' })).toBeChecked();
  });

  it('keeps a new stuck pixel fixer unticked like at first', () => {
    window.sessionStorage.setItem(
      'device-tests.device-check',
      JSON.stringify({ ticked: ['alpha'], offered: ['alpha'], results: {}, notes: {}, ran: false }),
    );
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' }), fakeTest('stuck-pixel', 2, 'Stuck pixel fixer', { group: 'screen' })]);
    expect(screen.getByRole('checkbox', { name: 'Stuck pixel fixer' })).not.toBeChecked();
  });

  it('saves the ids it offered next to the ticks', () => {
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'screen' }), fakeTest('beta', 2, 'Beta', { group: 'screen' })]);
    const kept = JSON.parse(window.sessionStorage.getItem('device-tests.device-check') ?? '{}');
    expect(kept.offered).toEqual(['alpha', 'beta']);
  });

  it('discards a saved check that has no list of offered tests and starts with all ticked', () => {
    window.sessionStorage.setItem(
      'device-tests.device-check',
      JSON.stringify({ ticked: ['alpha'], results: {}, notes: { alpha: 'old' }, ran: true }),
    );
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' }), fakeTest('beta', 2, 'Beta', { group: 'input' })]);
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Beta' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Note: Alpha' })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Run checks' })).toBeInTheDocument();
  });

  it('starts from the default when saved data is not a check', () => {
    window.sessionStorage.setItem('device-tests.device-check', '{"ticked":5}');
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' })]);
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
  });

  it('copies the summary with every row, grouped, and saves it as a text file made on the device', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => 'blob:summary');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    renderCheck([
      fakeTest('alpha', 1, 'Alpha', { group: 'screen', autoCheck: async () => ({ result: 'works', reading: '5 m' }) }),
      fakeTest('beta', 2, 'Beta', { group: 'input' }),
      fakeTest('stuck-pixel', 3, 'Stuck pixel fixer', { group: 'screen' }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Run checks' }));
    await screen.findByRole('button', { name: 'Run again' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Note: Beta' }), { target: { value: 'sticky' } });

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    const copied = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(copied).toContain('Device check\nBrowser: ');
    expect(copied).toContain('\nScreen\n  Alpha: Works - 5 m\n  Stuck pixel fixer: Skipped\n\nInput\n  Beta: Needs you (sticky)\n');

    fireEvent.click(screen.getByRole('button', { name: 'Save as text file' }));
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalled();
    expect(document.querySelector('a[download]')).toBeNull();
    click.mockRestore();
  });

  it('keeps the browser and system versions left to right in the Arabic device line', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      configurable: true,
    });
    chooseLanguage('ar');
    renderCheck([fakeTest('alpha', 1, 'Alpha', { group: 'input' })]);
    const browser = await screen.findByText('Chrome 120.0.0.0');
    expect(browser).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText('Windows 10 or 11')).toHaveAttribute('dir', 'ltr');
    expect(browser.parentElement).toHaveTextContent('المتصفح: Chrome 120.0.0.0 · نظام التشغيل: Windows 10 or 11');
  });
});
