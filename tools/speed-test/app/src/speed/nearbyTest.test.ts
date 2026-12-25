import { describe, expect, it, vi } from 'vitest';
import type { MeasureOutcome, MeasureProgress } from './measureTypes';
import { coloFromTrace, type EngineHandlers, type EngineResults, type NearbyDeps, placeForColo, startNearby } from './nearbyTest';

function results(
  parts: Partial<ReturnType<EngineResults['getSummary']>>,
  down: [number, number][] = [],
  up: [number, number][] = [],
): EngineResults {
  return {
    getSummary: () => parts,
    getDownloadBandwidthPoints: () => down.map(([ms, bps]) => ({ bps, measTime: new Date(ms) })),
    getUploadBandwidthPoints: () => up.map(([ms, bps]) => ({ bps, measTime: new Date(ms) })),
  };
}

async function setup(colo: string | null = null) {
  let handlers: EngineHandlers | null = null;
  const pause = vi.fn();
  const deps: NearbyDeps = {
    createEngine: async () => ({
      start: (given) => {
        handlers = given;
      },
      pause,
    }),
    readColo: async () => colo,
    now: () => 1000,
  };
  const progress: MeasureProgress[] = [];
  const done: MeasureOutcome[] = [];
  const handle = startNearby({ onProgress: (p) => progress.push(p), onDone: (o) => done.push(o) }, deps);
  await vi.waitFor(() => expect(handlers).not.toBeNull());
  const engine = () => {
    if (!handlers) throw new Error('engine not started');
    return handlers;
  };
  return { engine, handle, progress, done, pause };
}

describe('nearby test', () => {
  it('names the step as the measurement type changes', async () => {
    const t = await setup();
    t.engine().onPhase({ index: 1, type: 'download' });
    t.engine().onPhase({ index: 2, type: 'latency' });
    t.engine().onPhase({ index: 7, type: 'upload' });
    expect(t.progress.map((p) => p.step)).toEqual(['nearby-download', 'nearby-delay', 'nearby-upload']);
    expect(t.progress.at(-1)?.fraction).toBeGreaterThan(0);
    expect(t.progress.at(-1)?.fraction).toBeLessThan(1);
  });

  it('turns live points into samples in Mbps, seconds from the first phase of that kind', async () => {
    const t = await setup();
    t.engine().onPhase({ index: 1, type: 'download' });
    t.engine().onResults(results({ download: 40e6 }, [[1500, 40e6]]));
    t.engine().onResults(
      results({ download: 50e6 }, [
        [1500, 40e6],
        [2000, 60e6],
      ]),
    );
    const last = t.progress.at(-1)?.result;
    expect(last?.downloadMbps).toBe(50);
    expect(last?.downloadSamples).toEqual([
      { seconds: 0.5, mbps: 40 },
      { seconds: 1, mbps: 60 },
    ]);
  });

  it('takes download, upload, delay, jitter and loss from the summary at the end', async () => {
    const t = await setup();
    t.engine().onFinish(results({ download: 90e6, upload: 20e6, latency: 12, jitter: 1.5, packetLoss: 0.01 }));
    expect(t.progress.at(-1)).toMatchObject({
      step: null,
      fraction: 1,
      result: { downloadMbps: 90, uploadMbps: 20, delayMs: 12, jitterMs: 1.5, packetLossPercent: 1 },
    });
    expect(t.done).toEqual([{ state: 'finished' }]);
  });

  it('leaves loss, delay and jitter missing when the library gives none', async () => {
    const t = await setup();
    t.engine().onFinish(results({ download: 90e6, upload: 20e6 }));
    expect(t.progress.at(-1)?.result).toMatchObject({ packetLossPercent: null, delayMs: null, jitterMs: null });
  });

  it('fails as unreachable when nothing was measured', async () => {
    const t = await setup();
    t.engine().onFinish(results({}));
    expect(t.done).toEqual([{ state: 'failed', reason: 'unreachable' }]);
  });

  it('fails an error as unreachable, interrupted after numbers, busy on 429', async () => {
    const first = await setup();
    first.engine().onError('Connection error', undefined);
    expect(first.done).toEqual([{ state: 'failed', reason: 'unreachable' }]);
    expect(first.pause).toHaveBeenCalled();

    const second = await setup();
    second.engine().onResults(results({ download: 10e6 }));
    second.engine().onError('Connection error', 500);
    expect(second.done).toEqual([{ state: 'failed', reason: 'interrupted' }]);

    const third = await setup();
    third.engine().onError('Too many', 429);
    expect(third.done).toEqual([{ state: 'failed', reason: 'busy' }]);
  });

  it('reports nothing after stop, and stops the library', async () => {
    const t = await setup();
    t.handle.stop();
    const count = t.progress.length;
    t.engine().onResults(results({ download: 10e6 }));
    t.engine().onFinish(results({ download: 10e6 }));
    t.engine().onError('late', 500);
    expect(t.progress).toHaveLength(count);
    expect(t.done).toEqual([]);
    expect(t.pause).toHaveBeenCalled();
  });

  it('reports the server place from the data centre code', async () => {
    const t = await setup('FRA');
    await vi.waitFor(() => expect(t.progress.some((p) => p.result.place)).toBe(true));
    expect(t.progress.find((p) => p.result.place)?.result.place).toEqual({ city: 'Frankfurt', country: 'DE' });
  });

  it('measures on and leaves the place empty when the place lookup fails', async () => {
    const done: MeasureOutcome[] = [];
    const progress: MeasureProgress[] = [];
    let handlers: EngineHandlers | null = null;
    startNearby(
      { onProgress: (p) => progress.push(p), onDone: (o) => done.push(o) },
      {
        createEngine: async () => ({
          start: (given) => {
            handlers = given;
          },
          pause: () => {},
        }),
        readColo: async () => Promise.reject(new TypeError('blocked')),
        now: () => 0,
      },
    );
    await vi.waitFor(() => expect(handlers).not.toBeNull());
    (handlers as EngineHandlers | null)?.onFinish(results({ download: 9e6, upload: 4e6, latency: 20 }));
    expect(done).toEqual([{ state: 'finished' }]);
    expect(progress.some((p) => p.result.place)).toBe(false);
  });

  it('fails as unsupported when the library cannot be made', async () => {
    const done: MeasureOutcome[] = [];
    startNearby(
      { onProgress: () => {}, onDone: (o) => done.push(o) },
      { createEngine: async () => Promise.reject(new TypeError('bad')), readColo: async () => null, now: () => 0 },
    );
    await vi.waitFor(() => expect(done).toEqual([{ state: 'failed', reason: 'unsupported' }]));
  });
});

describe('placeForColo', () => {
  it('gives city and country for a known code and the code itself otherwise', () => {
    expect(placeForColo('bgw')).toEqual({ city: 'Baghdad', country: 'IQ' });
    expect(placeForColo('OTP')).toEqual({ city: 'Bucharest', country: 'RO' });
    expect(placeForColo('XNH')).toEqual({ city: 'Nasiriyah', country: 'IQ' });
    expect(placeForColo('ZZZ')).toEqual({ city: 'ZZZ', country: null });
  });

  it('knows the usual European and Middle East codes', () => {
    const codes =
      'FRA AMS LHR CDG MRS IST DXB BGW EBL NJF BSR XNH ISU AMM KWI DOH BAH RUH JED MCT TLV BEY CAI SOF VIE WAW PRG MXP FCO MAD ARN ATH ZRH BUD OTP'.split(
        ' ',
      );
    for (const code of codes) expect(placeForColo(code).country, code).not.toBeNull();
  });
});

describe('coloFromTrace', () => {
  it('reads the colo line of the trace', () => {
    expect(coloFromTrace('fl=1\nvisit_scheme=https\ncolo=OTP\nloc=IQ\n')).toBe('OTP');
  });

  it('gives null when the line is missing or empty', () => {
    expect(coloFromTrace('loc=IQ\n')).toBeNull();
    expect(coloFromTrace('colo=\n')).toBeNull();
    expect(coloFromTrace('')).toBeNull();
  });
});
