import { startAbroad } from './abroadTest';
import { DEFAULT_COUNTRY } from './countries';
import type { MeasureCallbacks, MeasureHandle, MeasureOutcome } from './measureTypes';
import { startNearby } from './nearbyTest';
import { emptyResult, idleRun, type ResultKey, type SpeedResult, type SpeedRun, type StartOptions } from './runState';

/** The longest each test may take. At the limit it ends as finished if its main numbers are in, else as `timeout`. */
export const NEARBY_LIMIT_MS = 90_000;
export const ABROAD_LIMIT_MS = 45_000;

/** Share of the whole run's progress taken by the nearby test when the abroad test follows it. */
const NEARBY_SHARE = 0.6;

export interface Runners {
  nearby: (callbacks: MeasureCallbacks) => MeasureHandle;
  abroad: (country: string, callbacks: MeasureCallbacks) => MeasureHandle;
}

const REAL_RUNNERS: Runners = {
  nearby: (callbacks) => startNearby(callbacks),
  abroad: (country, callbacks) => startAbroad(country, callbacks),
};

/** The run in progress, kept outside the page so a page drawn anew (a language change) picks it up. */
let snapshot: SpeedRun = idleRun();
let active: { stop: () => void } | null = null;
const listeners = new Set<() => void>();

function publish(next: SpeedRun): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function subscribeRun(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRun(): SpeedRun {
  return snapshot;
}

/** Forgets the run and its results. Does not stop a running test; call `stopRun` first. */
export function resetRun(): void {
  publish(idleRun());
}

/** Where a test's result lives in the run: one of the default run's two, or an extra location's by its country. */
type Slot = ResultKey | { country: string };

function resultAt(run: SpeedRun, slot: Slot): SpeedResult {
  if (typeof slot === 'string') return run[slot];
  return run.extras.find((entry) => entry.country === slot.country)?.result ?? emptyResult();
}

/** The run with the slot's result set; an extra location not yet in the list is added at its end. */
function withResult(run: SpeedRun, slot: Slot, result: SpeedResult): SpeedRun {
  if (typeof slot === 'string') return { ...run, [slot]: result };
  const entry = { country: slot.country, result };
  const at = run.extras.findIndex((extra) => extra.country === slot.country);
  const extras = at === -1 ? [...run.extras, entry] : run.extras.map((extra, index) => (index === at ? entry : extra));
  return { ...run, extras };
}

function patchResult(slot: Slot, patch: Partial<SpeedResult>, rest: Partial<SpeedRun> = {}): void {
  publish(withResult({ ...snapshot, ...rest }, slot, { ...resultAt(snapshot, slot), ...patch }));
}

/** At the limit the far test counts as finished once download and upload are in. */
const farEnough = (result: SpeedResult): boolean => result.downloadMbps !== null && result.uploadMbps !== null;

function settledPatch(outcome: MeasureOutcome): Partial<SpeedResult> {
  return outcome.state === 'failed' ? { state: 'failed', reason: outcome.reason } : { state: 'finished', reason: null };
}

interface Phase {
  key: Slot;
  start: (callbacks: MeasureCallbacks) => MeasureHandle;
  limitMs: number;
  /** True when what was measured by the limit is enough to count the test as finished; what is missing stays null. */
  enough: (result: SpeedResult) => boolean;
  /** Turns the test's own 0 to 1 into the whole run's. */
  toProgress: (fraction: number) => number;
  /** Where the whole run stands when this test has ended. */
  endProgress: number;
  next: () => void;
}

/** Runs one test. Once it has ended, stopped or timed out, nothing it reports changes the run. */
function runPhase(phase: Phase): void {
  let open = true;
  let handle: MeasureHandle | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    open = false;
    clearTimeout(timer);
    handle?.stop();
    active = null;
  };

  const end = (outcome: MeasureOutcome) => {
    if (!open) return;
    close();
    patchResult(phase.key, settledPatch(outcome), { step: null, progress: phase.endProgress });
    phase.next();
  };

  active = { stop: close };
  timer = setTimeout(
    () => end(phase.enough(resultAt(snapshot, phase.key)) ? { state: 'finished' } : { state: 'failed', reason: 'timeout' }),
    phase.limitMs,
  );
  handle = phase.start({
    onProgress: ({ step, fraction, result }) => {
      if (!open) return;
      patchResult(phase.key, result, { step, progress: phase.toProgress(fraction) });
    },
    onDone: end,
  });
  if (!open) handle.stop();
}

function finishRun(): void {
  publish({ ...snapshot, status: 'finished', step: null, progress: 1 });
}

/** Runs the nearby test, then the far one against `DEFAULT_COUNTRY`. A failed nearby test does not stop the far one. Forgets extra locations. */
export function startRun(options: StartOptions, runners: Runners = REAL_RUNNERS): void {
  if (snapshot.status === 'running') return;

  const abroad: ResultKey = 'abroad';
  if (!navigator.onLine) {
    publish({
      ...idleRun(),
      status: 'finished',
      progress: 1,
      nearby: { ...emptyResult('failed'), reason: 'offline' },
      abroad: options.skipAbroad ? emptyResult('skipped') : { ...emptyResult('failed'), reason: 'offline' },
    });
    return;
  }

  const nearbyShare = options.skipAbroad ? 1 : NEARBY_SHARE;
  publish({
    ...idleRun(),
    status: 'running',
    nearby: emptyResult('running'),
    abroad: emptyResult(options.skipAbroad ? 'skipped' : 'waiting'),
  });

  const runAbroad = () => {
    patchResult(abroad, { state: 'running' });
    runPhase({
      key: abroad,
      start: (callbacks) => runners.abroad(DEFAULT_COUNTRY, callbacks),
      limitMs: ABROAD_LIMIT_MS,
      enough: farEnough,
      toProgress: (fraction) => NEARBY_SHARE + (1 - NEARBY_SHARE) * fraction,
      endProgress: 1,
      next: finishRun,
    });
  };

  runPhase({
    key: 'nearby',
    start: runners.nearby,
    limitMs: NEARBY_LIMIT_MS,
    enough: (result) => result.downloadMbps !== null && result.uploadMbps !== null && result.delayMs !== null,
    toProgress: (fraction) => nearbyShare * fraction,
    endProgress: nearbyShare,
    next: options.skipAbroad ? finishRun : runAbroad,
  });
}

/**
 * Runs the far test alone against `country`, with the far test's limit, when no test is running. `DEFAULT_COUNTRY` runs
 * `abroad` again; another country adds its result to `extras`, or replaces its earlier one. The other results stay.
 */
export function startExtra(country: string, runners: Runners = REAL_RUNNERS): void {
  if (snapshot.status === 'running') return;

  const slot: Slot = country === DEFAULT_COUNTRY ? 'abroad' : { country };
  const base: SpeedRun = { ...snapshot, step: null, extraCountry: country };
  if (!navigator.onLine) {
    publish(withResult({ ...base, status: 'finished', progress: 1 }, slot, { ...emptyResult('failed'), reason: 'offline' }));
    return;
  }

  publish(withResult({ ...base, status: 'running', progress: 0 }, slot, emptyResult('running')));
  runPhase({
    key: slot,
    start: (callbacks) => runners.abroad(country, callbacks),
    limitMs: ABROAD_LIMIT_MS,
    enough: farEnough,
    toProgress: (fraction) => fraction,
    endProgress: 1,
    next: finishRun,
  });
}

/** Ends the running test at once. Finished numbers stay; the running result reads stopped. */
export function stopRun(): void {
  if (snapshot.status !== 'running') return;
  active?.stop();
  const stopIfRunning = (result: SpeedResult): SpeedResult =>
    result.state === 'running' || result.state === 'waiting' ? { ...result, state: 'stopped' } : result;
  publish({
    ...snapshot,
    status: 'stopped',
    step: null,
    nearby: stopIfRunning(snapshot.nearby),
    abroad: stopIfRunning(snapshot.abroad),
    extras: snapshot.extras.map((extra) => ({ ...extra, result: stopIfRunning(extra.result) })),
  });
}
