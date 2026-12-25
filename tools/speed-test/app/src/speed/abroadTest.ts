import type { Ndt7, Ndt7ClientData, Ndt7Config, Ndt7ServerData, Ndt7Urls } from '@m-lab/ndt7';
// `?url&no-inline` makes the build write each worker as its own file under /speed-test/ instead of a data: address.
import downloadWorkerFile from '@m-lab/ndt7/src/ndt7-download-worker.js?url&no-inline';
import uploadWorkerFile from '@m-lab/ndt7/src/ndt7-upload-worker.js?url&no-inline';
import type { MeasureCallbacks, MeasureHandle, MeasureOutcome } from './measureTypes';
import type { FailureReason, RunStep, ServerPlace, SpeedResult, SpeedSample } from './runState';

const FINDER = 'https://locate.measurementlab.net/v2/nearest/ndt/ndt7';

/** Each ndt7 direction runs about this long; it scales the progress inside the download and the upload. */
const DIRECTION_SECONDS = 10;

/** Share of the abroad progress taken by finding the server, then by the download; the upload takes the rest. */
const AFTER_LOCATE = 0.05;
const AFTER_DOWNLOAD = 0.5;

export interface WorkerTracker {
  /** Ends every worker made since tracking began, and with it their connections. */
  terminate: () => void;
  /** Gives `Worker` back as it was. */
  release: () => void;
}

interface WorkerLike {
  terminate: () => void;
}

type WorkerConstructor = new (url: string) => WorkerLike;

/** ndt7 makes its workers inside the library and gives no handle to end them, so every `Worker` made while tracking is kept. */
export function trackWorkers(root: { Worker: WorkerConstructor }): WorkerTracker {
  const original = root.Worker;
  const made: WorkerLike[] = [];
  class Tracked extends original {
    constructor(url: string) {
      super(url);
      made.push(this);
    }
  }
  root.Worker = Tracked;
  return {
    terminate: () => {
      for (const worker of made) worker.terminate();
      made.length = 0;
    },
    release: () => {
      if (root.Worker === Tracked) root.Worker = original;
    },
  };
}

export interface AbroadDeps {
  fetchFinder: (url: string, signal: AbortSignal) => Promise<Response>;
  loadNdt7: () => Promise<Ndt7>;
  workerFiles: { download: string; upload: string };
  trackWorkers: () => WorkerTracker;
  supported: () => boolean;
}

const REAL_DEPS: AbroadDeps = {
  fetchFinder: (url, signal) => fetch(url, { signal }),
  loadNdt7: async () => (await import('@m-lab/ndt7')).default,
  workerFiles: { download: downloadWorkerFile, upload: uploadWorkerFile },
  trackWorkers: () => trackWorkers(globalThis),
  supported: () => typeof Worker !== 'undefined' && typeof WebSocket !== 'undefined',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type Located = { urls: Ndt7Urls; place: ServerPlace } | { reason: FailureReason };

/** Asks M-Lab's finder for a server in `country` only (`strict=true`) and hands back the server's addresses. */
async function locate(country: string, deps: AbroadDeps, signal: AbortSignal): Promise<Located> {
  const query = new URLSearchParams({ country, strict: 'true', client_name: 'fnx-tools-speed-test' });
  let response: Response;
  try {
    response = await deps.fetchFinder(`${FINDER}?${query}`, signal);
  } catch {
    return { reason: 'unreachable' };
  }
  if (response.status === 429) return { reason: 'busy' };
  // 204 is an empty answer; the finder answers 500 "Failed to lookup nearest machines" when the country has none.
  if (response.status === 204 || response.status === 500) return { reason: 'no-server' };
  if (!response.ok) return { reason: 'unreachable' };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { reason: 'no-server' };
  }
  const first = isRecord(body) && Array.isArray(body.results) ? body.results[0] : undefined;
  if (!isRecord(first) || !isRecord(first.urls)) return { reason: 'no-server' };
  const download = first.urls['wss:///ndt/v7/download'];
  const upload = first.urls['wss:///ndt/v7/upload'];
  if (typeof download !== 'string' || typeof upload !== 'string') return { reason: 'no-server' };
  const location = isRecord(first.location) ? first.location : {};
  const place: ServerPlace = {
    city: typeof location.city === 'string' && location.city !== '' ? location.city : null,
    country: typeof location.country === 'string' && location.country !== '' ? location.country : null,
  };
  return { urls: { '///ndt/v7/download': download, '///ndt/v7/upload': upload }, place };
}

/** Round-trip time in milliseconds from the server's smallest reading; ndt7 gives it in microseconds. */
function delayOf(server: Ndt7ServerData | undefined): number | null {
  const micros = server?.TCPInfo?.MinRTT ?? server?.BBRInfo?.MinRTT;
  return typeof micros === 'number' ? micros / 1000 : null;
}

function resentOf(server: Ndt7ServerData | undefined): number | null {
  const sent = server?.TCPInfo?.BytesSent;
  const resent = server?.TCPInfo?.BytesRetrans;
  if (typeof sent !== 'number' || typeof resent !== 'number' || sent <= 0) return null;
  return (resent / sent) * 100;
}

/** Megabits per second the server counted as received over its own elapsed time (microseconds); null when it sent no usable pair. */
function receivedMbpsOf(server: Ndt7ServerData | undefined): number | null {
  const bytes = server?.TCPInfo?.BytesReceived;
  const micros = server?.TCPInfo?.ElapsedTime;
  if (typeof bytes !== 'number' || typeof micros !== 'number' || bytes <= 0 || micros <= 0) return null;
  return (bytes * 8) / micros;
}

/** Measures the line to an M-Lab server in `country`. Never reports after `stop` or `onDone`. */
export function startAbroad(country: string, callbacks: MeasureCallbacks, deps: AbroadDeps = REAL_DEPS): MeasureHandle {
  let live = true;
  const abort = new AbortController();
  let tracker: WorkerTracker | null = null;
  let step: RunStep | null = null;

  const close = () => {
    live = false;
    abort.abort();
    tracker?.terminate();
    tracker?.release();
  };

  const finish = (outcome: MeasureOutcome) => {
    if (!live) return;
    close();
    callbacks.onDone(outcome);
  };

  const report = (result: Partial<SpeedResult>, fraction: number) => {
    if (live) callbacks.onProgress({ step, fraction, result });
  };

  const failedOutcome = (reason: FailureReason): MeasureOutcome => ({ state: 'failed', reason });

  async function run(): Promise<void> {
    if (!deps.supported()) return finish(failedOutcome('unsupported'));
    step = 'abroad-locate';
    report({}, 0);
    const located = await locate(country, deps, abort.signal);
    if (!live) return;
    if ('reason' in located) return finish(failedOutcome(located.reason));
    report({ place: located.place }, AFTER_LOCATE);

    const ndt7 = await deps.loadNdt7();
    if (!live) return;
    tracker = deps.trackWorkers();
    const urls = Promise.resolve(located.urls);
    const config: Ndt7Config = {
      // The page has said so only after the visitor pressed Start.
      userAcceptedDataPolicy: true,
      downloadworkerfile: deps.workerFiles.download,
      uploadworkerfile: deps.workerFiles.upload,
    };

    const downloadSamples: SpeedSample[] = [];
    let downloadFailed = false;
    let downloadSeen = false;
    let downloadLast: Ndt7ClientData | undefined;
    let downloadServer: Ndt7ServerData | undefined;
    step = 'abroad-download';
    report({}, AFTER_LOCATE);
    const downloadCode = await ndt7.downloadTest(
      config,
      {
        error: () => {
          downloadFailed = true;
        },
        downloadMeasurement: ({ Source, Data }) => {
          if (!live || Source !== 'client' || typeof Data.MeanClientMbps !== 'number') return;
          downloadSeen = true;
          const seconds = Data.ElapsedTime ?? 0;
          downloadSamples.push({ seconds, mbps: Data.MeanClientMbps });
          const progress = Math.min(seconds / DIRECTION_SECONDS, 1);
          report(
            { downloadMbps: Data.MeanClientMbps, downloadSamples: [...downloadSamples] },
            AFTER_LOCATE + (AFTER_DOWNLOAD - AFTER_LOCATE) * progress,
          );
        },
        downloadComplete: ({ LastClientMeasurement, LastServerMeasurement }) => {
          downloadLast = LastClientMeasurement;
          downloadServer = LastServerMeasurement;
        },
      },
      urls,
    );
    if (!live) return;
    const downloadMbps = typeof downloadLast?.MeanClientMbps === 'number' ? downloadLast.MeanClientMbps : null;
    if (downloadMbps !== null)
      report({ downloadMbps, delayMs: delayOf(downloadServer), resentPercent: resentOf(downloadServer) }, AFTER_DOWNLOAD);
    if (downloadFailed || downloadCode !== 0 || !downloadSeen) {
      return finish(failedOutcome(downloadSeen ? 'interrupted' : 'unreachable'));
    }

    const uploadSamples: SpeedSample[] = [];
    let uploadFailed = false;
    let uploadSeen = false;
    let uploadLast: Ndt7ClientData | undefined;
    let uploadServer: Ndt7ServerData | undefined;
    step = 'abroad-upload';
    report({}, AFTER_DOWNLOAD);
    const uploadCode = await ndt7.uploadTest(
      config,
      {
        error: () => {
          uploadFailed = true;
        },
        uploadMeasurement: ({ Source, Data }) => {
          if (!live || Source !== 'client' || typeof Data.MeanClientMbps !== 'number') return;
          uploadSeen = true;
          const seconds = Data.ElapsedTime ?? 0;
          uploadSamples.push({ seconds, mbps: Data.MeanClientMbps });
          const progress = Math.min(seconds / DIRECTION_SECONDS, 1);
          report({ uploadMbps: Data.MeanClientMbps, uploadSamples: [...uploadSamples] }, AFTER_DOWNLOAD + (1 - AFTER_DOWNLOAD) * progress);
        },
        uploadComplete: ({ LastClientMeasurement, LastServerMeasurement }) => {
          uploadLast = LastClientMeasurement;
          uploadServer = LastServerMeasurement;
        },
      },
      urls,
    );
    if (!live) return;
    // The browser counts bytes handed to the socket as sent, which reads high; the server's count is what arrived.
    const uploadMbps = receivedMbpsOf(uploadServer) ?? (typeof uploadLast?.MeanClientMbps === 'number' ? uploadLast.MeanClientMbps : null);
    if (uploadMbps !== null) report({ uploadMbps }, 1);
    // On a slow line the server's readings queue behind the download's data and may never arrive; during upload they do.
    if (delayOf(downloadServer) === null && delayOf(uploadServer) !== null) report({ delayMs: delayOf(uploadServer) }, 1);
    if (uploadFailed || uploadCode !== 0 || !uploadSeen) {
      return finish(failedOutcome(uploadSeen ? 'interrupted' : 'unreachable'));
    }
    step = null;
    report({}, 1);
    finish({ state: 'finished' });
  }

  run().catch(() => finish(failedOutcome('unreachable')));

  return { stop: close };
}
