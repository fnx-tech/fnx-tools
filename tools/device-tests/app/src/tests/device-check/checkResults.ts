import type { BadgeTone } from '@fenix/ui';
import { appWords } from '../../app/language/appWords';
import type { AutoCheckResult, TestDefinition, TestGroup } from '../../app/registry/testDefinition';
import { deviceCheckWords as w } from './words';

/** `skip` is a test left unticked; `not-run` a ticked automatic test before the first run. */
export type CheckResult = AutoCheckResult | 'skip' | 'not-run';

/** What is known of one test: its result and, for an automatic one, the main fact it found. */
export interface CheckEntry {
  result: CheckResult;
  reading?: string;
}

/** The entry a row shows: unticked is skipped; otherwise what was found or answered, else what is still waiting. */
export function entryOf(test: TestDefinition, ticked: ReadonlySet<string>, results: Readonly<Record<string, CheckEntry>>): CheckEntry {
  if (!ticked.has(test.id)) return { result: 'skip' };
  return results[test.id] ?? { result: test.autoCheck ? 'not-run' : 'needs-you' };
}

/** Results a person sets on a row. */
export const PERSON_RESULTS = ['works', 'does-not-work'] as const;

export const RESULT_TONES: Readonly<Record<CheckResult, BadgeTone>> = {
  works: 'success',
  'does-not-work': 'error',
  'permission-refused': 'warning',
  'not-supported': 'neutral',
  'needs-you': 'info',
  seen: 'neutral',
  skip: 'neutral',
  'not-run': 'neutral',
};

export function resultText(result: CheckResult): string {
  switch (result) {
    case 'permission-refused':
      return appWords('shared.permission.title');
    case 'not-supported':
      return appWords('shared.not-supported.title');
    case 'works':
      return w('device-check.works');
    case 'does-not-work':
      return w('device-check.does-not-work');
    case 'needs-you':
      return w('device-check.needs-you');
    case 'seen':
      return w('device-check.seen');
    case 'skip':
      return w('device-check.skipped');
    case 'not-run':
      return w('device-check.not-run');
  }
}

/** A group's id: one of the fixed list, or `other` for a test the list does not place. */
export type GroupId = TestGroup | 'other';

export const GROUP_KEYS: Readonly<Record<GroupId, string>> = {
  screen: 'device-check.group.screen',
  input: 'device-check.group.input',
  'sound-camera': 'device-check.group.sound-camera',
  'sensors-location': 'device-check.group.sensors-location',
  device: 'device-check.group.device',
  other: 'device-check.group.other',
};

export interface SummaryRow {
  name: string;
  result: string;
  reading?: string;
  note?: string;
}

export interface SummaryGroup {
  name: string;
  rows: readonly SummaryRow[];
}

/** The summary as plain text, grouped as the table is, for the clipboard and the saved file. */
export function summaryText(deviceLine: string, groups: readonly SummaryGroup[]): string {
  const body = groups.flatMap((group) => [
    group.name,
    ...group.rows.map((row) => {
      const reading = row.reading ? ` - ${row.reading}` : '';
      const note = row.note ? ` (${row.note})` : '';
      return `  ${row.name}: ${row.result}${reading}${note}`;
    }),
    '',
  ]);
  return [w('device-check.title'), deviceLine, '', ...body].join('\n');
}
