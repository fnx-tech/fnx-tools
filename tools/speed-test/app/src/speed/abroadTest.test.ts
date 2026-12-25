import type { Ndt7, Ndt7Callbacks, Ndt7ServerData } from '@m-lab/ndt7';
import { describe, expect, it, vi } from 'vitest';
import { type AbroadDeps, startAbroad, trackWorkers } from './abroadTest';
import type { MeasureOutcome, MeasureProgress } from './measureTypes';

const URLS = { 'wss:///ndt/v7/download': 'wss://m/down', 'wss:///ndt/v7/upload': 'wss://m/up' };
const FOUND = { results: [{ urls: URLS, location: { city: 'Frankfurt', country: 'DE' } }] };

function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

interface Fakes {
  deps: AbroadDeps;
  progress: MeasureProgress[];
  done: MeasureOutcome[];
  urls: string[];
  terminate: ReturnType<typeof vi.fn>;
}

function setup(
  finder: () => Promise<Response>,
  ndt7: Partial<Ndt7> = {},
  supported = true,
): Fakes & { handle: ReturnType<typeof startAbroad> } {
  const urls: string[] = [];
  const terminate = vi.fn();
  const deps: AbroadDeps = {
    fetchFinder: async (url) => {
      urls.push(url);
      return finder();
    },
    loadNdt7: async () => ({ downloadTest: async () => 0, uploadTest: async () => 0, ...ndt7 }),
    workerFiles: { download: '/d.js', upload: '/u.js' },
    trackWorkers: () => ({ terminate, release: () => {} }),
    supported: () => supported,
  };
  const progress: MeasureProgress[] = [];
  const done: MeasureOutcome[] = [];
  const handle = startAbroad('DE', { onProgress: (p) => progress.push(p), onDone: (o) => done.push(o) }, deps);
  return { deps, progress, done, urls, terminate, handle };
}

const server = { TCPInfo: { MinRTT: 25000, BytesSent: 1000, BytesRetrans: 20 } };

describe('abroad test', () => {
  it('asks the finder for the chosen country only', async () => {
    const t = setup(async () => reply(204));
    await vi.waitFor(() => expect(t.done).toHaveLength(1));
    const query = new URL(t.urls[0] ?? '').searchParams;
    expect(query.get('country')).toBe('DE');
    expect(query.get('strict')).toBe('true');
  });

  it('gives no-server for 204, an empty result, and the finder 500', async () => {
    for (const make of [
      () => reply(204),
      () => reply(200, { results: [] }),
      () => reply(500, { error: 'Failed to lookup nearest machines' }),
    ]) {
      const t = setup(async () => make());
      await vi.waitFor(() => expect(t.done).toEqual([{ state: 'failed', reason: 'no-server' }]));
    }
  });

  it('gives busy for 429 and unreachable when the finder cannot be reached', async () => {
    const busy = setup(async () => reply(429));
    await vi.waitFor(() => expect(busy.done).toEqual([{ state: 'failed', reason: 'busy' }]));
    const down = setup(async () => Promise.reject(new TypeError('network')));
    await vi.waitFor(() => expect(down.done).toEqual([{ state: 'failed', reason: 'unreachable' }]));
  });

  it('fails as unsupported without workers or sockets', async () => {
    const t = setup(async () => reply(200, FOUND), {}, false);
    await vi.waitFor(() => expect(t.done).toEqual([{ state: 'failed', reason: 'unsupported' }]));
  });

  it('runs download then upload, with samples, place, delay and resent share', async () => {
    const calls: string[] = [];
    const ndt7: Partial<Ndt7> = {
      downloadTest: async (config, cb: Ndt7Callbacks) => {
        calls.push('download');
        expect(config.userAcceptedDataPolicy).toBe(true);
        expect(config.downloadworkerfile).toBe('/d.js');
        cb.downloadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 30 } });
        cb.downloadMeasurement?.({ Source: 'server', Data: server });
        cb.downloadComplete?.({ LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 35 }, LastServerMeasurement: server });
        return 0;
      },
      uploadTest: async (config, cb: Ndt7Callbacks) => {
        calls.push('upload');
        expect(config.uploadworkerfile).toBe('/u.js');
        cb.uploadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 2, MeanClientMbps: 8 } });
        cb.uploadComplete?.({ LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 9 } });
        return 0;
      },
    };
    const t = setup(async () => reply(200, FOUND), ndt7);
    await vi.waitFor(() => expect(t.done).toEqual([{ state: 'finished' }]));
    expect(calls).toEqual(['download', 'upload']);
    const merged = Object.assign({}, ...t.progress.map((p) => p.result));
    expect(merged).toMatchObject({
      place: { city: 'Frankfurt', country: 'DE' },
      downloadMbps: 35,
      uploadMbps: 9,
      delayMs: 25,
      resentPercent: 2,
      downloadSamples: [{ seconds: 1, mbps: 30 }],
      uploadSamples: [{ seconds: 2, mbps: 8 }],
    });
    expect(t.progress.map((p) => p.step)).toContain('abroad-locate');
    expect(t.progress.at(-1)?.fraction).toBe(1);
    const fractions = t.progress.map((p) => p.fraction);
    expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
  });

  it('takes the delay from the upload when the download brought no server reading, and leaves resent empty', async () => {
    const ndt7: Partial<Ndt7> = {
      downloadTest: async (_config, cb: Ndt7Callbacks) => {
        cb.downloadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 4 } });
        cb.downloadComplete?.({ LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 4 } });
        return 0;
      },
      uploadTest: async (_config, cb: Ndt7Callbacks) => {
        cb.uploadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 2, MeanClientMbps: 5 } });
        cb.uploadComplete?.({
          LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 5 },
          LastServerMeasurement: { TCPInfo: { MinRTT: 40000 } },
        });
        return 0;
      },
    };
    const t = setup(async () => reply(200, FOUND), ndt7);
    await vi.waitFor(() => expect(t.done).toEqual([{ state: 'finished' }]));
    const merged = Object.assign({}, ...t.progress.map((p) => p.result));
    expect(merged).toMatchObject({ delayMs: 40, resentPercent: null });
  });

  it("reports the server's received bytes over its elapsed microseconds as the upload speed, and the browser's figure when the server sent none", async () => {
    const run = async (server: Ndt7ServerData | undefined) => {
      const ndt7: Partial<Ndt7> = {
        downloadTest: async (_config, cb: Ndt7Callbacks) => {
          cb.downloadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 4 } });
          cb.downloadComplete?.({ LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 4 } });
          return 0;
        },
        uploadTest: async (_config, cb: Ndt7Callbacks) => {
          cb.uploadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 2, MeanClientMbps: 50 } });
          cb.uploadComplete?.({ LastClientMeasurement: { ElapsedTime: 10, MeanClientMbps: 50 }, LastServerMeasurement: server });
          return 0;
        },
      };
      const t = setup(async () => reply(200, FOUND), ndt7);
      await vi.waitFor(() => expect(t.done).toEqual([{ state: 'finished' }]));
      return Object.assign({}, ...t.progress.map((p) => p.result)).uploadMbps;
    };
    // 12.5 MB in 10 s is 10 Mbps
    expect(await run({ TCPInfo: { BytesReceived: 12_500_000, ElapsedTime: 10_000_000 } })).toBe(10);
    expect(await run(undefined)).toBe(50);
    expect(await run({ TCPInfo: { BytesReceived: 5, ElapsedTime: 0 } })).toBe(50);
  });

  it('fails as unreachable when the download never started, and keeps going no further', async () => {
    const uploadTest = vi.fn(async () => 0);
    const t = setup(async () => reply(200, FOUND), {
      downloadTest: async (_config, cb) => {
        cb.error('error');
        return 1;
      },
      uploadTest,
    });
    await vi.waitFor(() => expect(t.done).toEqual([{ state: 'failed', reason: 'unreachable' }]));
    expect(uploadTest).not.toHaveBeenCalled();
    expect(t.terminate).toHaveBeenCalled();
  });

  it('fails as interrupted when the upload breaks after readings', async () => {
    const t = setup(async () => reply(200, FOUND), {
      downloadTest: async (_config, cb) => {
        cb.downloadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 30 } });
        cb.downloadComplete?.({ LastClientMeasurement: { MeanClientMbps: 30 } });
        return 0;
      },
      uploadTest: async (_config, cb) => {
        cb.uploadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 5 } });
        cb.error('error');
        return 16;
      },
    });
    await vi.waitFor(() => expect(t.done).toEqual([{ state: 'failed', reason: 'interrupted' }]));
  });

  it('reports nothing after stop and ends the workers', async () => {
    let release: () => void = () => {};
    const t = setup(async () => reply(200, FOUND), {
      downloadTest: async (_config, cb) => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        cb.downloadMeasurement?.({ Source: 'client', Data: { ElapsedTime: 1, MeanClientMbps: 30 } });
        return 0;
      },
    });
    await vi.waitFor(() => expect(t.progress.some((p) => p.step === 'abroad-download')).toBe(true));
    t.handle.stop();
    const count = t.progress.length;
    release();
    await Promise.resolve();
    expect(t.progress).toHaveLength(count);
    expect(t.done).toEqual([]);
    expect(t.terminate).toHaveBeenCalled();
  });
});

describe('trackWorkers', () => {
  it('ends every worker made while tracking and gives Worker back', () => {
    const ended: string[] = [];
    class FakeWorker {
      constructor(readonly name: string) {}
      terminate() {
        ended.push(this.name);
      }
    }
    const root = { Worker: FakeWorker };
    const tracker = trackWorkers(root);
    new root.Worker('a');
    new root.Worker('b');
    tracker.terminate();
    expect(ended).toEqual(['a', 'b']);
    tracker.release();
    expect(root.Worker).toBe(FakeWorker);
  });
});
