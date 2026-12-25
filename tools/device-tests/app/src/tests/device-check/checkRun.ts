import type { AutoCheckOutcome } from '../../app/registry/testDefinition';
import type { CheckEntry } from './checkResults';
import { loadCheck } from './checkStore';

/** How long an automatic check may take to answer, such as a camera permission prompt left open. */
export const CHECK_TIMEOUT_MS = 20_000;

/** The run in progress, kept outside the page so a page drawn anew (a language change) picks it up. */
export interface RunSnapshot {
  busy: ReadonlySet<string>;
  total: number;
  /** `null` until a result is set; the page then reads the saved ones. */
  results: Readonly<Record<string, CheckEntry>> | null;
}

export interface RunCheck {
  id: string;
  check: () => Promise<AutoCheckOutcome>;
}

const IDLE: RunSnapshot = { busy: new Set(), total: 0, results: null };

let snapshot: RunSnapshot = IDLE;
const listeners = new Set<() => void>();

function publish(next: RunSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function subscribeRun(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRun(): RunSnapshot {
  return snapshot;
}

/** Forgets the run and its results. */
export function resetRun(): void {
  publish(IDLE);
}

function currentResults(): Readonly<Record<string, CheckEntry>> {
  return snapshot.results ?? loadCheck()?.results ?? {};
}

export function updateResults(update: (previous: Readonly<Record<string, CheckEntry>>) => Readonly<Record<string, CheckEntry>>): void {
  publish({ ...snapshot, results: update(currentResults()) });
}

/** Runs the checks together; one that throws or never answers within the time limit reads "does not work" and the others go on. */
export function startRun(checks: readonly RunCheck[], noAnswerReading: string): void {
  publish({ ...snapshot, busy: new Set(checks.map(({ id }) => id)), total: checks.length });
  for (const { id, check } of checks) {
    let settled = false;
    const settle = (entry: CheckEntry) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const busy = new Set(snapshot.busy);
      busy.delete(id);
      publish({ ...snapshot, busy, results: { ...currentResults(), [id]: entry } });
    };
    const timer = window.setTimeout(() => settle({ result: 'does-not-work', reading: noAnswerReading }), CHECK_TIMEOUT_MS);
    new Promise<AutoCheckOutcome>((resolve) => resolve(check())).then(settle, () => settle({ result: 'does-not-work' }));
  }
}
