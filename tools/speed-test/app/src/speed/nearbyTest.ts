import type { MeasureCallbacks, MeasureHandle } from './measureTypes';
import type { RunStep, ServerPlace, SpeedResult, SpeedSample } from './runState';

/** Phases in the pinned `@cloudflare/speedtest` default measurement list; the library may end earlier, so progress stays under 1 until it finishes. */
const NEARBY_PHASES = 24;

const COLO_URL = 'https://speed.cloudflare.com/cdn-cgi/trace';

/** Cloudflare data centre codes (IATA) for the Middle East and Europe. A code not here is shown as the code itself. */
const COLO_PLACES: Readonly<Record<string, ServerPlace>> = {
  AMM: { city: 'Amman', country: 'JO' },
  BGW: { city: 'Baghdad', country: 'IQ' },
  BSR: { city: 'Basra', country: 'IQ' },
  EBL: { city: 'Erbil', country: 'IQ' },
  ISU: { city: 'Sulaymaniyah', country: 'IQ' },
  XNH: { city: 'Nasiriyah', country: 'IQ' },
  NJF: { city: 'Najaf', country: 'IQ' },
  KWI: { city: 'Kuwait City', country: 'KW' },
  BAH: { city: 'Manama', country: 'BH' },
  DOH: { city: 'Doha', country: 'QA' },
  DXB: { city: 'Dubai', country: 'AE' },
  AUH: { city: 'Abu Dhabi', country: 'AE' },
  MCT: { city: 'Muscat', country: 'OM' },
  RUH: { city: 'Riyadh', country: 'SA' },
  JED: { city: 'Jeddah', country: 'SA' },
  DMM: { city: 'Dammam', country: 'SA' },
  TLV: { city: 'Tel Aviv', country: 'IL' },
  BEY: { city: 'Beirut', country: 'LB' },
  CAI: { city: 'Cairo', country: 'EG' },
  IST: { city: 'Istanbul', country: 'TR' },
  ADB: { city: 'Izmir', country: 'TR' },
  ESB: { city: 'Ankara', country: 'TR' },
  TBS: { city: 'Tbilisi', country: 'GE' },
  EVN: { city: 'Yerevan', country: 'AM' },
  GYD: { city: 'Baku', country: 'AZ' },
  FRA: { city: 'Frankfurt', country: 'DE' },
  DUS: { city: 'Dusseldorf', country: 'DE' },
  HAM: { city: 'Hamburg', country: 'DE' },
  MUC: { city: 'Munich', country: 'DE' },
  BER: { city: 'Berlin', country: 'DE' },
  AMS: { city: 'Amsterdam', country: 'NL' },
  BRU: { city: 'Brussels', country: 'BE' },
  LHR: { city: 'London', country: 'GB' },
  MAN: { city: 'Manchester', country: 'GB' },
  EDI: { city: 'Edinburgh', country: 'GB' },
  DUB: { city: 'Dublin', country: 'IE' },
  CDG: { city: 'Paris', country: 'FR' },
  MRS: { city: 'Marseille', country: 'FR' },
  MAD: { city: 'Madrid', country: 'ES' },
  BCN: { city: 'Barcelona', country: 'ES' },
  LIS: { city: 'Lisbon', country: 'PT' },
  MXP: { city: 'Milan', country: 'IT' },
  FCO: { city: 'Rome', country: 'IT' },
  VIE: { city: 'Vienna', country: 'AT' },
  ZRH: { city: 'Zurich', country: 'CH' },
  CPH: { city: 'Copenhagen', country: 'DK' },
  OSL: { city: 'Oslo', country: 'NO' },
  ARN: { city: 'Stockholm', country: 'SE' },
  HEL: { city: 'Helsinki', country: 'FI' },
  WAW: { city: 'Warsaw', country: 'PL' },
  PRG: { city: 'Prague', country: 'CZ' },
  BUD: { city: 'Budapest', country: 'HU' },
  ATH: { city: 'Athens', country: 'GR' },
  OTP: { city: 'Bucharest', country: 'RO' },
  SOF: { city: 'Sofia', country: 'BG' },
  BEG: { city: 'Belgrade', country: 'RS' },
  KBP: { city: 'Kyiv', country: 'UA' },
  RIX: { city: 'Riga', country: 'LV' },
  VNO: { city: 'Vilnius', country: 'LT' },
  TLL: { city: 'Tallinn', country: 'EE' },
};

/** The place for a Cloudflare data centre code: its city and country if the code is known, else the code in `city`. */
export function placeForColo(code: string): ServerPlace {
  const known = COLO_PLACES[code.toUpperCase()];
  return known ?? { city: code, country: null };
}

/** The data centre code in the `colo=` line of Cloudflare's plain-text trace, or null when there is none. */
export function coloFromTrace(text: string): string | null {
  for (const line of text.split('\n')) {
    const match = /^colo=([A-Za-z0-9]+)\s*$/.exec(line);
    if (match?.[1]) return match[1];
  }
  return null;
}

/** The part of the library's results this file reads. Speeds are in bits per second, times in milliseconds, loss a share from 0 to 1. */
export interface EngineResults {
  getSummary: () => { download?: number; upload?: number; latency?: number; jitter?: number; packetLoss?: number };
  getDownloadBandwidthPoints: () => { bps: number; measTime: Date }[];
  getUploadBandwidthPoints: () => { bps: number; measTime: Date }[];
}

export interface EngineHandlers {
  /** `type` is the library's measurement type: `latency`, `download`, `upload` or another. */
  onPhase: (phase: { index: number; type: string }) => void;
  onResults: (results: EngineResults) => void;
  onFinish: (results: EngineResults) => void;
  /** `status` is the HTTP status of the failed request when there was one. */
  onError: (message: string, status?: number) => void;
}

export interface NearbyEngine {
  start: (handlers: EngineHandlers) => void;
  /** Stops the library's requests. */
  pause: () => void;
}

export interface NearbyDeps {
  createEngine: () => Promise<NearbyEngine>;
  /** The Cloudflare data centre code serving this visitor, or null when it cannot be read. */
  readColo: (signal: AbortSignal) => Promise<string | null>;
  now: () => number;
}

async function createRealEngine(): Promise<NearbyEngine> {
  const { default: SpeedTest } = await import('@cloudflare/speedtest');
  // Not started here, and the results log to Cloudflare is off: nothing is sent to Cloudflare beyond the measuring requests.
  const engine = new SpeedTest({ autoStart: false, logAimApiUrl: null });
  return {
    start: (handlers) => {
      engine.onPhaseChange = ({ measurementId, measurement }) => handlers.onPhase({ index: measurementId, type: measurement.type });
      engine.onResultsChange = () => handlers.onResults(engine.results);
      engine.onFinish = (results) => handlers.onFinish(results);
      engine.onError = (message, status) => handlers.onError(message, status);
      engine.play();
    },
    pause: () => engine.pause(),
  };
}

async function readRealColo(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(COLO_URL, { signal });
  if (!response.ok) return null;
  return coloFromTrace(await response.text());
}

const REAL_DEPS: NearbyDeps = { createEngine: createRealEngine, readColo: readRealColo, now: () => Date.now() };

const STEP_OF_TYPE: Readonly<Record<string, RunStep>> = {
  download: 'nearby-download',
  upload: 'nearby-upload',
  latency: 'nearby-delay',
};

const MBPS = 1e6;

/** Measures the line to Cloudflare's nearest server. The test keeps its own lists and never reports after `stop` or `onDone`. */
export function startNearby(callbacks: MeasureCallbacks, deps: NearbyDeps = REAL_DEPS): MeasureHandle {
  let live = true;
  let engine: NearbyEngine | null = null;
  const abort = new AbortController();
  let step: RunStep | null = null;
  let fraction = 0;
  let downloadStartedAt: number | null = null;
  let uploadStartedAt: number | null = null;
  const downloadSamples: SpeedSample[] = [];
  const uploadSamples: SpeedSample[] = [];
  let latest: Partial<SpeedResult> = {};

  const close = () => {
    live = false;
    abort.abort();
    engine?.pause();
  };

  const report = (result: Partial<SpeedResult>) => {
    latest = { ...latest, ...result };
    callbacks.onProgress({ step, fraction, result });
  };

  const readResults = (results: EngineResults): Partial<SpeedResult> => {
    const summary = results.getSummary();
    const next: Partial<SpeedResult> = {
      downloadMbps: summary.download === undefined ? null : summary.download / MBPS,
      uploadMbps: summary.upload === undefined ? null : summary.upload / MBPS,
      delayMs: summary.latency ?? null,
      jitterMs: summary.jitter ?? null,
    };
    const addSamples = (
      points: { bps: number; measTime: Date }[],
      samples: SpeedSample[],
      startedAt: number | null,
    ): readonly SpeedSample[] | undefined => {
      if (points.length === samples.length) return undefined;
      for (const point of points.slice(samples.length)) {
        samples.push({
          seconds: Math.max(0, (point.measTime.getTime() - (startedAt ?? point.measTime.getTime())) / 1000),
          mbps: point.bps / MBPS,
        });
      }
      return [...samples];
    };
    const download = addSamples(results.getDownloadBandwidthPoints(), downloadSamples, downloadStartedAt);
    if (download) next.downloadSamples = download;
    const upload = addSamples(results.getUploadBandwidthPoints(), uploadSamples, uploadStartedAt);
    if (upload) next.uploadSamples = upload;
    return next;
  };

  const finish = (outcome: Parameters<MeasureCallbacks['onDone']>[0]) => {
    close();
    callbacks.onDone(outcome);
  };

  deps
    .createEngine()
    .then((created) => {
      if (!live) return;
      engine = created;
      created.start({
        onPhase: ({ index, type }) => {
          if (!live) return;
          step = STEP_OF_TYPE[type] ?? step;
          if (type === 'download') downloadStartedAt ??= deps.now();
          if (type === 'upload') uploadStartedAt ??= deps.now();
          fraction = Math.min(index / NEARBY_PHASES, 0.99);
          callbacks.onProgress({ step, fraction, result: {} });
        },
        onResults: (results) => {
          if (live) report(readResults(results));
        },
        onFinish: (results) => {
          if (!live) return;
          const summary = results.getSummary();
          const final = { ...readResults(results), packetLossPercent: summary.packetLoss === undefined ? null : summary.packetLoss * 100 };
          step = null;
          fraction = 1;
          report(final);
          const measured = final.downloadMbps !== null || final.uploadMbps !== null;
          finish(measured ? { state: 'finished' } : { state: 'failed', reason: 'unreachable' });
        },
        onError: (_message, status) => {
          if (!live) return;
          const measured = latest.downloadMbps != null || latest.uploadMbps != null;
          step = null;
          const reason = measured ? 'interrupted' : 'unreachable';
          finish({ state: 'failed', reason: status === 429 ? 'busy' : reason });
        },
      });
    })
    .catch(() => {
      if (live) finish({ state: 'failed', reason: 'unsupported' });
    });

  deps
    .readColo(abort.signal)
    .then((code) => {
      if (live && code) report({ place: placeForColo(code) });
    })
    .catch(() => {});

  return { stop: close };
}
