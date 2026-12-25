import type { FailureReason, RunStep, SpeedResult } from './runState';

/** One report from a running test. `result` holds only the fields that changed; a list field carries the whole list. */
export interface MeasureProgress {
  /** Null when no step is running. */
  step: RunStep | null;
  /** 0 to 1 within this test. */
  fraction: number;
  result: Partial<SpeedResult>;
}

export type MeasureOutcome = { state: 'finished' } | { state: 'failed'; reason: FailureReason };

export interface MeasureCallbacks {
  onProgress: (progress: MeasureProgress) => void;
  /** Called once; no report follows it. */
  onDone: (outcome: MeasureOutcome) => void;
}

export interface MeasureHandle {
  /** Closes every connection and worker at once. Calls neither callback afterwards. */
  stop: () => void;
}
