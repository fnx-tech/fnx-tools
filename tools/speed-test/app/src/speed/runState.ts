/** What the page reads of a speed test run. The measuring code writes it; the page only draws it. */

export type RunStatus = 'idle' | 'running' | 'stopped' | 'finished';

export type RunStep = 'nearby-download' | 'nearby-upload' | 'nearby-delay' | 'abroad-locate' | 'abroad-download' | 'abroad-upload';

export type ResultState = 'waiting' | 'running' | 'finished' | 'failed' | 'stopped' | 'skipped';

export type FailureReason = 'offline' | 'unreachable' | 'no-server' | 'busy' | 'unsupported' | 'timeout' | 'interrupted';

export type ResultKey = 'nearby' | 'abroad';

/** The far test against one more country, after the default run; `abroad` holds the default country's. */
export interface ExtraResult {
  /** ISO 3166-1 alpha-2 code, upper case, as chosen. */
  country: string;
  result: SpeedResult;
}

/** Either part is null when the service did not report it. */
export interface ServerPlace {
  city: string | null;
  /** ISO 3166-1 alpha-2 code, upper case. */
  country: string | null;
}

/** One reading of a live speed: seconds since the step began, and Mbps. */
export interface SpeedSample {
  seconds: number;
  mbps: number;
}

/** In every number field, null means not measured or not reached; it never means zero. */
export interface SpeedResult {
  state: ResultState;
  /** Set only while `state` is `failed`. */
  reason: FailureReason | null;
  place: ServerPlace | null;
  downloadMbps: number | null;
  uploadMbps: number | null;
  delayMs: number | null;
  jitterMs: number | null;
  /** Nearby only; null when the library gives none. */
  packetLossPercent: number | null;
  /** Abroad only: bytes the server sent again, as a share of bytes sent. */
  resentPercent: number | null;
  downloadSamples: readonly SpeedSample[];
  uploadSamples: readonly SpeedSample[];
}

export interface SpeedRun {
  status: RunStatus;
  /** Null when no step is running. */
  step: RunStep | null;
  /** 0 to 1 across the whole run. */
  progress: number;
  /** The default run's two tests; `abroad` is against `DEFAULT_COUNTRY`. */
  nearby: SpeedResult;
  abroad: SpeedResult;
  /** One per country, in the order each was first run; never holds `DEFAULT_COUNTRY`, whose result is `abroad`. */
  extras: readonly ExtraResult[];
  /** The country the latest action was an extra location for; null while the latest action is the default run. */
  extraCountry: string | null;
}

export interface StartOptions {
  skipAbroad: boolean;
}

export function emptyResult(state: ResultState = 'waiting'): SpeedResult {
  return {
    state,
    reason: null,
    place: null,
    downloadMbps: null,
    uploadMbps: null,
    delayMs: null,
    jitterMs: null,
    packetLossPercent: null,
    resentPercent: null,
    downloadSamples: [],
    uploadSamples: [],
  };
}

export function idleRun(): SpeedRun {
  return { status: 'idle', step: null, progress: 0, nearby: emptyResult(), abroad: emptyResult(), extras: [], extraCountry: null };
}
