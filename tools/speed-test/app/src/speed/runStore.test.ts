import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeasureCallbacks } from './measureTypes';
import { ABROAD_LIMIT_MS, getRun, NEARBY_LIMIT_MS, type Runners, resetRun, startExtra, startRun, stopRun } from './runStore';

interface FakeTest {
  callbacks: MeasureCallbacks;
  stops: number;
  country?: string;
}

function fakeRunners() {
  const started: ('nearby' | 'abroad')[] = [];
  const nearby: FakeTest[] = [];
  const abroad: FakeTest[] = [];
  const runners: Runners = {
    nearby: (callbacks) => {
      started.push('nearby');
      const test: FakeTest = { callbacks, stops: 0 };
      nearby.push(test);
      return { stop: () => test.stops++ };
    },
    abroad: (country, callbacks) => {
      started.push('abroad');
      const test: FakeTest = { callbacks, stops: 0, country };
      abroad.push(test);
      return { stop: () => test.stops++ };
    },
  };
  return { runners, started, nearby, abroad };
}

const OPTIONS = { skipAbroad: false };

beforeEach(() => {
  vi.useFakeTimers();
  stopRun();
  resetRun();
});

afterEach(() => {
  stopRun();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('run store', () => {
  it('runs nearby then abroad and never both', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    expect(fake.started).toEqual(['nearby']);
    expect(getRun().abroad.state).toBe('waiting');
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    expect(fake.started).toEqual(['nearby', 'abroad']);
    expect(fake.abroad[0]?.country).toBe('DE');
    expect(getRun().nearby.state).toBe('finished');
    expect(getRun().abroad.state).toBe('running');
    fake.abroad[0]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().status).toBe('finished');
    expect(getRun().progress).toBe(1);
  });

  it('runs abroad after a nearby failure', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onDone({ state: 'failed', reason: 'unreachable' });
    expect(getRun().nearby).toMatchObject({ state: 'failed', reason: 'unreachable' });
    expect(fake.started).toEqual(['nearby', 'abroad']);
  });

  it('keeps finished numbers on Stop and marks the running one stopped', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 0.5, result: { downloadMbps: 80 } });
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    fake.abroad[0]?.callbacks.onProgress({ step: 'abroad-download', fraction: 0.4, result: { downloadMbps: 12 } });
    stopRun();
    expect(getRun().status).toBe('stopped');
    expect(getRun().step).toBeNull();
    expect(getRun().nearby).toMatchObject({ state: 'finished', downloadMbps: 80 });
    expect(getRun().abroad).toMatchObject({ state: 'stopped', downloadMbps: 12 });
    expect(fake.abroad[0]?.stops).toBe(1);
  });

  it('marks a test that had not started yet as stopped on Stop', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    stopRun();
    expect(getRun().nearby.state).toBe('stopped');
    expect(getRun().abroad.state).toBe('stopped');
    expect(fake.started).toEqual(['nearby']);
  });

  it('ignores a late event after Stop', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    stopRun();
    const before = getRun();
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-upload', fraction: 0.9, result: { uploadMbps: 99 } });
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    expect(getRun()).toBe(before);
    expect(fake.started).toEqual(['nearby']);
  });

  it('ignores a late event from a test that already finished', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 0.5, result: { downloadMbps: 50 } });
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 0.6, result: { downloadMbps: 1 } });
    expect(getRun().nearby.downloadMbps).toBe(50);
    expect(fake.abroad).toHaveLength(1);
  });

  it('gives no-server and busy from the test as the abroad reason', () => {
    for (const reason of ['no-server', 'busy'] as const) {
      const fake = fakeRunners();
      startRun(OPTIONS, fake.runners);
      fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
      fake.abroad[0]?.callbacks.onDone({ state: 'failed', reason });
      expect(getRun().abroad).toMatchObject({ state: 'failed', reason });
      expect(getRun().status).toBe('finished');
    }
  });

  it('starts nothing when offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    expect(fake.started).toEqual([]);
    expect(getRun().nearby).toMatchObject({ state: 'failed', reason: 'offline' });
    expect(getRun().abroad).toMatchObject({ state: 'failed', reason: 'offline' });
    expect(getRun().status).toBe('finished');
  });

  it('Nearby only hides nothing in the store but runs no far test: abroad is marked skipped and progress reaches 1', () => {
    const fake = fakeRunners();
    startRun({ skipAbroad: true }, fake.runners);
    expect(getRun().abroad.state).toBe('skipped');
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 0.5, result: {} });
    expect(getRun().progress).toBe(0.5);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    expect(fake.started).toEqual(['nearby']);
    expect(getRun().abroad.state).toBe('skipped');
    expect(getRun().status).toBe('finished');
    expect(getRun().progress).toBe(1);
    expect(getRun().extras).toEqual([]);
  });

  it('takes the first 60 percent for nearby and the last 40 for abroad', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 0.5, result: {} });
    expect(getRun().progress).toBeCloseTo(0.3);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().progress).toBeCloseTo(0.6);
    fake.abroad[0]?.callbacks.onProgress({ step: 'abroad-upload', fraction: 0.5, result: {} });
    expect(getRun().progress).toBeCloseTo(0.8);
  });

  it('ends a test over its limit as timeout when a main number is missing, and goes on', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({
      step: 'nearby-download',
      fraction: 0.2,
      result: { downloadMbps: 30, uploadMbps: 5 },
    });
    vi.advanceTimersByTime(NEARBY_LIMIT_MS);
    expect(getRun().nearby).toMatchObject({ state: 'failed', reason: 'timeout', downloadMbps: 30 });
    expect(fake.nearby[0]?.stops).toBe(1);
    expect(fake.started).toEqual(['nearby', 'abroad']);
    vi.advanceTimersByTime(ABROAD_LIMIT_MS);
    expect(getRun().abroad).toMatchObject({ state: 'failed', reason: 'timeout' });
    expect(getRun().status).toBe('finished');
  });

  it('ends a slow nearby test at its limit as finished when download, upload and delay are in, loss left empty', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({
      step: 'nearby-download',
      fraction: 0.8,
      result: { downloadMbps: 5, uploadMbps: 5.5, delayMs: 123, jitterMs: 7 },
    });
    vi.advanceTimersByTime(NEARBY_LIMIT_MS);
    expect(getRun().nearby).toMatchObject({
      state: 'finished',
      reason: null,
      downloadMbps: 5,
      uploadMbps: 5.5,
      delayMs: 123,
      packetLossPercent: null,
    });
    expect(fake.nearby[0]?.stops).toBe(1);
    expect(fake.started).toEqual(['nearby', 'abroad']);
  });

  it('ends a nearby test at its limit as timeout when delay is missing', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-upload', fraction: 0.5, result: { downloadMbps: 5, uploadMbps: 5.5 } });
    vi.advanceTimersByTime(NEARBY_LIMIT_MS);
    expect(getRun().nearby).toMatchObject({ state: 'failed', reason: 'timeout' });
  });

  it('ends the abroad test at its limit as finished when download and upload are in', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    fake.abroad[0]?.callbacks.onProgress({ step: 'abroad-upload', fraction: 0.9, result: { downloadMbps: 12, uploadMbps: 3 } });
    vi.advanceTimersByTime(ABROAD_LIMIT_MS);
    expect(getRun().abroad).toMatchObject({ state: 'finished', reason: null, downloadMbps: 12, uploadMbps: 3, delayMs: null });
    expect(getRun().status).toBe('finished');
  });

  it('ends the abroad test at its limit as timeout when upload is missing', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    fake.abroad[0]?.callbacks.onProgress({ step: 'abroad-download', fraction: 0.4, result: { downloadMbps: 12 } });
    vi.advanceTimersByTime(ABROAD_LIMIT_MS);
    expect(getRun().abroad).toMatchObject({ state: 'failed', reason: 'timeout', downloadMbps: 12 });
  });

  it('does not start a second run while one is running', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    startRun(OPTIONS, fake.runners);
    expect(fake.nearby).toHaveLength(1);
  });

  it('the default run uses Germany', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    expect(fake.abroad[0]?.country).toBe('DE');
    expect(getRun().extraCountry).toBeNull();
  });
});

/** A default run with both tests finished, and the fake that ran it. */
function finishedDefaultRun() {
  const fake = fakeRunners();
  startRun(OPTIONS, fake.runners);
  fake.nearby[0]?.callbacks.onProgress({ step: 'nearby-download', fraction: 1, result: { downloadMbps: 100 } });
  fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
  fake.abroad[0]?.callbacks.onProgress({ step: 'abroad-download', fraction: 1, result: { downloadMbps: 70 } });
  fake.abroad[0]?.callbacks.onDone({ state: 'finished' });
  return fake;
}

describe('run store, extra locations', () => {
  it('an extra location adds a result and does not touch Nearby or Germany', () => {
    const fake = finishedDefaultRun();
    const { nearby, abroad } = getRun();
    startExtra('FR', fake.runners);
    expect(fake.started).toEqual(['nearby', 'abroad', 'abroad']);
    expect(fake.abroad[1]?.country).toBe('FR');
    expect(getRun()).toMatchObject({ status: 'running', extraCountry: 'FR', progress: 0 });
    expect(getRun().extras).toEqual([{ country: 'FR', result: expect.objectContaining({ state: 'running' }) }]);
    fake.abroad[1]?.callbacks.onProgress({ step: 'abroad-download', fraction: 0.5, result: { downloadMbps: 40 } });
    expect(getRun().step).toBe('abroad-download');
    expect(getRun().progress).toBe(0.5);
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().status).toBe('finished');
    expect(getRun().extras[0]?.result).toMatchObject({ state: 'finished', downloadMbps: 40 });
    expect(getRun().nearby).toBe(nearby);
    expect(getRun().abroad).toBe(abroad);
  });

  it('keeps each extra location in the order first run', () => {
    const fake = finishedDefaultRun();
    startExtra('FR', fake.runners);
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    startExtra('JP', fake.runners);
    fake.abroad[2]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().extras.map((extra) => extra.country)).toEqual(['FR', 'JP']);
  });

  it('running the same extra country again replaces its result', () => {
    const fake = finishedDefaultRun();
    startExtra('FR', fake.runners);
    fake.abroad[1]?.callbacks.onProgress({ step: 'abroad-download', fraction: 1, result: { downloadMbps: 40 } });
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    startExtra('JP', fake.runners);
    fake.abroad[2]?.callbacks.onDone({ state: 'finished' });
    startExtra('FR', fake.runners);
    expect(getRun().extras.map((extra) => [extra.country, extra.result.state, extra.result.downloadMbps])).toEqual([
      ['FR', 'running', null],
      ['JP', 'finished', null],
    ]);
    fake.abroad[3]?.callbacks.onProgress({ step: 'abroad-download', fraction: 1, result: { downloadMbps: 55 } });
    fake.abroad[3]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().extras).toHaveLength(2);
    expect(getRun().extras[0]?.result.downloadMbps).toBe(55);
  });

  it('running Germany as an extra location runs the default far test again and adds no extra', () => {
    const fake = finishedDefaultRun();
    const { nearby } = getRun();
    startExtra('DE', fake.runners);
    expect(getRun().abroad.state).toBe('running');
    expect(getRun().abroad.downloadMbps).toBeNull();
    fake.abroad[1]?.callbacks.onProgress({ step: 'abroad-download', fraction: 1, result: { downloadMbps: 65 } });
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    expect(getRun().abroad).toMatchObject({ state: 'finished', downloadMbps: 65 });
    expect(getRun().extras).toEqual([]);
    expect(getRun().nearby).toBe(nearby);
  });

  it('an extra location cannot start while a test runs', () => {
    const fake = fakeRunners();
    startRun(OPTIONS, fake.runners);
    startExtra('FR', fake.runners);
    expect(fake.started).toEqual(['nearby']);
    expect(getRun().extras).toEqual([]);
    fake.nearby[0]?.callbacks.onDone({ state: 'finished' });
    fake.abroad[0]?.callbacks.onDone({ state: 'finished' });
    startExtra('FR', fake.runners);
    startExtra('JP', fake.runners);
    expect(fake.abroad.map((test) => test.country)).toEqual(['DE', 'FR']);
    expect(getRun().extras.map((extra) => extra.country)).toEqual(['FR']);
  });

  it('Stop during an extra location marks only it stopped', () => {
    const fake = finishedDefaultRun();
    startExtra('JP', fake.runners);
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    startExtra('FR', fake.runners);
    fake.abroad[2]?.callbacks.onProgress({ step: 'abroad-download', fraction: 0.4, result: { downloadMbps: 12 } });
    stopRun();
    expect(getRun().status).toBe('stopped');
    expect(fake.abroad[2]?.stops).toBe(1);
    expect(getRun().nearby.state).toBe('finished');
    expect(getRun().abroad.state).toBe('finished');
    expect(getRun().extras.map((extra) => [extra.country, extra.result.state])).toEqual([
      ['JP', 'finished'],
      ['FR', 'stopped'],
    ]);
    expect(getRun().extras[1]?.result.downloadMbps).toBe(12);
  });

  it('ignores a late event from an extra location after Stop', () => {
    const fake = finishedDefaultRun();
    startExtra('FR', fake.runners);
    stopRun();
    const before = getRun();
    fake.abroad[1]?.callbacks.onProgress({ step: 'abroad-upload', fraction: 0.9, result: { uploadMbps: 99 } });
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    expect(getRun()).toBe(before);
  });

  it('no server in the extra country gives no-server on that result only', () => {
    const fake = finishedDefaultRun();
    startExtra('ZA', fake.runners);
    fake.abroad[1]?.callbacks.onDone({ state: 'failed', reason: 'no-server' });
    expect(getRun().extras[0]).toEqual({ country: 'ZA', result: expect.objectContaining({ state: 'failed', reason: 'no-server' }) });
    expect(getRun().nearby).toMatchObject({ state: 'finished', reason: null });
    expect(getRun().abroad).toMatchObject({ state: 'finished', reason: null });
    expect(getRun().status).toBe('finished');
  });

  it('ends an extra location at the far limit as timeout when upload is missing', () => {
    const fake = finishedDefaultRun();
    startExtra('FR', fake.runners);
    fake.abroad[1]?.callbacks.onProgress({ step: 'abroad-download', fraction: 0.4, result: { downloadMbps: 12 } });
    vi.advanceTimersByTime(ABROAD_LIMIT_MS);
    expect(getRun().extras[0]?.result).toMatchObject({ state: 'failed', reason: 'timeout', downloadMbps: 12 });
    expect(fake.abroad[1]?.stops).toBe(1);
    expect(getRun().status).toBe('finished');
  });

  it('starts no extra location when offline and marks only it offline', () => {
    const fake = finishedDefaultRun();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    startExtra('FR', fake.runners);
    expect(fake.abroad).toHaveLength(1);
    expect(getRun().extras[0]?.result).toMatchObject({ state: 'failed', reason: 'offline' });
    expect(getRun().abroad.state).toBe('finished');
  });

  it('forgets the extra locations when the default run starts again', () => {
    const fake = finishedDefaultRun();
    startExtra('FR', fake.runners);
    fake.abroad[1]?.callbacks.onDone({ state: 'finished' });
    startRun(OPTIONS, fake.runners);
    expect(getRun().extras).toEqual([]);
    expect(getRun().extraCountry).toBeNull();
  });
});
