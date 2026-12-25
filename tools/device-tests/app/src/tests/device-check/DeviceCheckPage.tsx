import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Label,
  Progress,
  Stack,
  type TableGroup,
  TableView,
  Text,
} from '@fenix/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLanguage } from '../../app/language/useLanguage';
import { registeredTests } from '../../app/registry/registeredTests';
import { TEST_GROUPS, type TestDefinition } from '../../app/registry/testDefinition';
import { usePageCleanup } from '../../shared';
import { type BrowserFacts, readBrowserFacts } from '../device-info/browserFacts';
import { CheckRow, type CheckRowData, CheckState } from './CheckRow';
import { type CheckEntry, entryOf, GROUP_KEYS, type GroupId, resultText, type SummaryGroup, summaryText } from './checkResults';
import { getRun, startRun, subscribeRun, updateResults } from './checkRun';
import { loadCheck, saveCheck } from './checkStore';
import { DeviceLine } from './DeviceLine';
import { SummaryActions } from './SummaryActions';
import { deviceCheckWords as w } from './words';

const SELF = 'device-check';

/** Tests that repair rather than check start unticked. */
const UNTICKED = new Set(['stuck-pixel']);

const NO_RESULTS: Readonly<Record<string, CheckEntry>> = {};

const GROUP_ORDER: readonly GroupId[] = [...TEST_GROUPS, 'other'];

function groupOf(test: TestDefinition): GroupId {
  return test.group !== undefined && TEST_GROUPS.includes(test.group) ? test.group : 'other';
}

export interface DeviceCheckPageProps {
  /** The tests to offer; the registry's list when left out. */
  tests?: readonly TestDefinition[];
}

/** One table of every test in groups: the ticked automatic checks run together, the rest wait for the visitor's answer. */
export function DeviceCheckPage({ tests = registeredTests }: DeviceCheckPageProps) {
  const { language } = useLanguage();
  const offered = tests.filter((test) => test.id !== SELF).sort((a, b) => a.order - b.order);
  const [saved] = useState(loadCheck);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => {
    const defaults = offered.filter((test) => !UNTICKED.has(test.id)).map((test) => test.id);
    if (saved === null) return new Set(defaults);
    const seen = new Set(saved.offered);
    return new Set([...saved.ticked, ...defaults.filter((id) => !seen.has(id))]);
  });
  const offeredIds = offered.map((test) => test.id).join('\n');
  const run = useSyncExternalStore(subscribeRun, getRun);
  const results = run.results ?? saved?.results ?? NO_RESULTS;
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>(saved?.notes ?? {});
  const [ran, setRan] = useState(saved?.ran ?? false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [facts, setFacts] = useState<BrowserFacts>({ browser: null, system: null, systemVersionHidden: false });

  useEffect(() => {
    saveCheck({ ticked: [...ticked], offered: offeredIds.split('\n').filter(Boolean), results, notes, ran });
  }, [ticked, offeredIds, results, notes, ran]);

  usePageCleanup(() => {
    for (const test of offered) test.tryNow?.stop?.();
  });

  useEffect(() => {
    let live = true;
    readBrowserFacts().then((found) => {
      if (live) setFacts(found);
    });
    return () => {
      live = false;
    };
  }, []);

  const automatic = offered.filter((test) => test.autoCheck !== undefined && ticked.has(test.id));
  const { busy, total } = run;
  const running = busy.size > 0;
  const done = total - busy.size;

  const startChecks = () => {
    setRan(true);
    const checks = automatic.flatMap((test) => (test.autoCheck ? [{ id: test.id, check: test.autoCheck }] : []));
    startRun(checks, w('device-check.no-answer'));
  };

  const state: CheckState = {
    ticked,
    results,
    notes,
    busy,
    onTick: (id, on) =>
      setTicked((previous) => {
        const next = new Set(previous);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    onAnswer: (id, result) =>
      updateResults((previous) => {
        const { [id]: _dropped, ...rest } = previous;
        return result === null ? rest : { ...rest, [id]: { result } };
      }),
    onNote: (id, note) => setNotes((previous) => ({ ...previous, [id]: note })),
  };

  const rows: CheckRowData[] = offered.map((test) => ({ id: test.id, test }));
  const groups: TableGroup<CheckRowData>[] = GROUP_ORDER.map((id) => ({
    key: id,
    separator: w(GROUP_KEYS[id]),
    items: rows.filter((row) => groupOf(row.test) === id),
  }));

  const browser = facts.browser ?? w('device-check.unknown');
  const system = facts.system ?? w('device-check.unknown');
  const deviceLine = w('device-check.device', { browser, system });
  const summary: SummaryGroup[] = groups
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      name: w(GROUP_KEYS[group.key as GroupId]),
      rows: group.items.map(({ test }) => {
        const entry = entryOf(test, ticked, results);
        return { name: test.words(test.titleKey), result: resultText(entry.result), reading: entry.reading, note: notes[test.id]?.trim() };
      }),
    }));
  const allTicked = offered.length > 0 && offered.every((test) => ticked.has(test.id));
  const someTicked = offered.some((test) => ticked.has(test.id));
  const testHeader = (
    <Label className="flex items-center gap-3">
      <Checkbox
        checked={allTicked ? true : someTicked ? 'indeterminate' : false}
        onCheckedChange={(on) => setTicked(on === true ? new Set(offered.map((test) => test.id)) : new Set())}
      />
      {w('device-check.column.test')}
    </Label>
  );
  const progress = w('device-check.progress', { done, total });

  return (
    <Stack gap="md">
      <Card>
        <CardHeader
          actions={
            <Button type="button" disabled={running || automatic.length === 0} onClick={startChecks}>
              {w(ran && !running ? 'device-check.run-again' : 'device-check.run')}
            </Button>
          }
        >
          <CardTitle>{w('device-check.tests-title')}</CardTitle>
        </CardHeader>
        <CardContent>
          {running && (
            <Stack gap="sm">
              <Progress value={(done / total) * 100} aria-label={progress} />
              <Text as="p" role="status" size="sm" tone="muted">
                {progress}
              </Text>
            </Stack>
          )}
          <CheckState.Provider value={state}>
            <TableView
              headers={[
                { key: 'test', label: testHeader, sortable: false },
                { key: 'result', label: w('device-check.column.result'), sortable: false, className: 'max-sm:hidden' },
                { key: 'note', label: w('device-check.column.note'), sortable: false, className: 'min-w-40 max-sm:hidden' },
              ]}
              data={rows}
              groups={groups}
              collapsibleGroups
              RowComponent={CheckRow}
              height="rows"
              resizableColumns={false}
              locale={language}
              bare
            />
          </CheckState.Provider>
        </CardContent>
      </Card>
      <DeviceLine browser={browser} system={system} />
      <div className="flex flex-wrap items-center gap-2">
        <SummaryActions text={summaryText(deviceLine, summary)} onCopied={setCopied} />
      </div>
      {copied !== null && (
        <Text as="p" role="status" size="sm" tone="muted">
          {w(copied ? 'device-check.copied' : 'device-check.copy-failed')}
        </Text>
      )}
      <Text as="p" tone="muted">
        {w('device-check.kept')}
      </Text>
    </Stack>
  );
}
