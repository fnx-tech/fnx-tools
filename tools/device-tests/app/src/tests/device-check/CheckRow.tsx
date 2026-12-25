import {
  Badge,
  Button,
  Checkbox,
  InlineLoader,
  Input,
  RowItem,
  TableCell,
  type TableViewRowProps,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { createContext, useContext, useState } from 'react';
import { useLanguage } from '../../app/language/useLanguage';
import type { TestDefinition } from '../../app/registry/testDefinition';
import { TestLink } from '../../app/router/TestLink';
import { type CheckEntry, entryOf, PERSON_RESULTS, RESULT_TONES, resultText } from './checkResults';
import { deviceCheckWords as w } from './words';

export interface CheckRowData {
  /** The row's `id`, which the table keeps for it. */
  id: string;
  test: TestDefinition;
}

export interface CheckState {
  ticked: ReadonlySet<string>;
  results: Readonly<Record<string, CheckEntry>>;
  notes: Readonly<Record<string, string>>;
  /** Tests whose automatic check is running. */
  busy: ReadonlySet<string>;
  onTick: (id: string, on: boolean) => void;
  /** `null` takes a person's answer back. */
  onAnswer: (id: string, result: (typeof PERSON_RESULTS)[number] | null) => void;
  onNote: (id: string, note: string) => void;
}

/** The rows are drawn by one component the table keeps, so what they show comes through here, not through props. */
export const CheckState = createContext<CheckState | null>(null);

/** Below the medium screen the row's cells stack, so every control stays in the one cell it is in and the table needs no sideways scroll. */
const STACKED = 'max-sm:block';
const STACKED_CELL = 'max-sm:block max-sm:h-auto max-sm:py-1';

/** One test's row: tick box with name, result, note. */
export function CheckRow({ data }: TableViewRowProps<CheckRowData>) {
  const state = useContext(CheckState);
  const { language } = useLanguage();
  const [refused, setRefused] = useState(false);
  if (state === null) throw new Error('CheckRow needs a CheckState around the table.');
  const { test } = data;
  const name = test.words(test.titleKey);
  const ticked = state.ticked.has(test.id);
  const entry = entryOf(test, state.ticked, state.results);
  const running = state.busy.has(test.id);
  const byPerson = test.autoCheck === undefined;
  const answer = entry.result === 'works' || entry.result === 'does-not-work' ? entry.result : '';
  const Icon = test.icon;
  const tryNow = byPerson ? test.tryNow : undefined;

  return (
    <RowItem className={STACKED}>
      <TableCell className={STACKED_CELL}>
        <div className="flex items-center gap-3">
          <Checkbox checked={ticked} onCheckedChange={(on) => state.onTick(test.id, on === true)} aria-label={name} />
          <Button asChild variant="link" touch>
            <TestLink id={test.id}>
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              <Text weight="medium">{name}</Text>
            </TestLink>
          </Button>
        </div>
      </TableCell>
      <TableCell className={STACKED_CELL}>
        <div className="flex flex-wrap items-center gap-2">
          {running ? <InlineLoader locale={language} /> : <Badge tone={RESULT_TONES[entry.result]}>{resultText(entry.result)}</Badge>}
          {entry.reading ? (
            <Text as="span" size="sm" tone="muted">
              <bdi>{entry.reading}</bdi>
            </Text>
          ) : null}
          {ticked && tryNow ? (
            <Button type="button" variant="outline" size="sm" touch onClick={() => setRefused(!tryNow.run())}>
              {test.words(tryNow.labelKey)}
            </Button>
          ) : null}
          {ticked && byPerson ? (
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              aria-label={name}
              value={answer}
              onValueChange={(value) => state.onAnswer(test.id, value === 'works' || value === 'does-not-work' ? value : null)}
            >
              {PERSON_RESULTS.map((result) => (
                <ToggleGroupItem key={result} value={result}>
                  {resultText(result)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : null}
          {ticked && (byPerson || entry.result === 'needs-you') ? (
            <Button asChild variant="link" touch>
              <TestLink id={test.id} aria-label={`${w('device-check.open-test')}: ${name}`}>
                <Text size="sm" underline>
                  {w('device-check.open-test')}
                </Text>
              </TestLink>
            </Button>
          ) : null}
          {refused && ticked && tryNow ? (
            <Text as="p" role="status" size="sm" tone="muted" className="basis-full">
              {w('device-check.try-refused')}
            </Text>
          ) : null}
        </div>
      </TableCell>
      <TableCell className={STACKED_CELL}>
        <Input
          value={state.notes[test.id] ?? ''}
          onChange={(event) => state.onNote(test.id, event.target.value)}
          placeholder={w('device-check.column.note')}
          aria-label={`${w('device-check.column.note')}: ${name}`}
        />
      </TableCell>
    </RowItem>
  );
}
