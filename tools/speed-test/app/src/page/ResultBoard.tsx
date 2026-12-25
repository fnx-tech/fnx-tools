import { Alert, AlertDescription, AlertTitle, Separator, Stack, Text } from '@fenix/ui';
import { Fragment } from 'react';
import { appWords } from '../app/language/appWords';
import { useLanguage } from '../app/language/useLanguage';
import { formatNumber } from '../shared/formatNumber';
import { NumberPhrase } from '../shared/NumberPhrase';
import type { FailureReason, ResultKey, ResultState, SpeedResult, SpeedRun } from '../speed/runState';
import { rowPlace } from './liveWords';
import {
  type Figure,
  figuresOf,
  formatFigure,
  type LiveTarget,
  type ResultRow,
  resultRows,
  rowTitle,
  UNIT_PHRASE_KEYS,
} from './resultFigures';
import { SpeedGraph, topSpeed } from './SpeedGraph';
import { downloadShare } from './verdict';

export interface ResultBoardProps {
  run: Pick<SpeedRun, 'nearby' | 'abroad' | 'extras'>;
  /** The server and figure being measured; that figure is drawn in the brand colour. Null between steps. */
  live: LiveTarget | null;
  /** Leaves out the speed graphs, so the board and the dial fit one phone screen while a test runs. */
  compact?: boolean;
}

/** The three figures every server has, in the order `figuresOf` gives them; the download leads. */
const COLUMNS = [
  { unitKey: 'unit.mbps', size: '4xl', weight: 'bold', graph: 'downloadSamples' },
  { unitKey: 'unit.mbps', size: '2xl', weight: 'semibold', graph: 'uploadSamples' },
  { unitKey: 'unit.ms', size: '2xl', weight: 'semibold', graph: null },
] as const;

type Column = (typeof COLUMNS)[number];

const STATE_LINES: Partial<Record<ResultState, { key: string; tone: 'muted' | 'status-warning' | 'status-error' }>> = {
  waiting: { key: 'state.waiting', tone: 'muted' },
  skipped: { key: 'state.skipped', tone: 'muted' },
  stopped: { key: 'state.stopped', tone: 'status-warning' },
  failed: { key: 'state.failed', tone: 'status-error' },
};

/** Failures that explain themselves with a message under the board. */
const MESSAGE_KEYS: Record<FailureReason, Record<ResultKey, string>> = {
  offline: { nearby: 'failure.offline', abroad: 'failure.offline' },
  unreachable: { nearby: 'failure.unreachable-nearby', abroad: 'failure.unreachable-abroad' },
  'no-server': { nearby: 'failure.no-server', abroad: 'failure.no-server' },
  busy: { nearby: 'failure.busy', abroad: 'failure.busy' },
  unsupported: { nearby: 'failure.unsupported', abroad: 'failure.unsupported' },
  timeout: { nearby: 'failure.timeout', abroad: 'failure.timeout' },
  interrupted: { nearby: 'failure.interrupted', abroad: 'failure.interrupted' },
};

/** Three figure columns on a phone, where each server's name sits on a line of its own; a name column before them from `sm`. */
const GRID = 'grid grid-cols-3 gap-x-3 sm:grid-cols-[minmax(0,1.25fr)_repeat(3,minmax(0,1fr))] sm:gap-x-8';
const FULL_ROW = 'col-span-3 grid grid-cols-subgrid sm:col-span-4';

/** What a figure with no number stands for, read out in its place. */
function missingKey(result: SpeedResult): string {
  if (result.state === 'running') return 'value.measuring';
  if (result.state === 'waiting') return 'value.waiting';
  if (result.state === 'stopped') return 'value.stopped';
  if (result.state === 'failed' && (result.reason === 'timeout' || result.reason === 'interrupted')) return 'value.unfinished';
  return 'value.not-measured';
}

/** A dash, read out as why the number is missing. */
function Missing({ result }: { result: SpeedResult }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{appWords(missingKey(result))}</span>
    </>
  );
}

/** A skipped test, or a failed one that never reached it, has nothing to add under its name. */
function showsOwnFigure(result: SpeedResult, figure: Figure): boolean {
  if (result.state === 'skipped') return false;
  return !(result.state === 'failed' && figure.value === null);
}

/** The figure each server has on its own (jitter nearby, data sent again abroad), small under its name. */
function OwnFigure({ figure, result }: { figure: Figure; result: SpeedResult }) {
  return (
    <Text size="xs" tone="muted" numeric className="whitespace-nowrap" data-slot="result-extra">
      {appWords(figure.labelKey)}{' '}
      {figure.value === null ? (
        <Missing result={result} />
      ) : (
        <Text weight="medium" tone="default">
          <NumberPhrase
            words={appWords}
            wordKey={UNIT_PHRASE_KEYS[figure.unit]}
            values={{ value: formatFigure(figure.unit, figure.value) }}
          />
        </Text>
      )}
    </Text>
  );
}

/** The row's name, then where its server is (or its state), its own small figure and, for an added country, its share of the nearby speed. */
function RowHead({ row, title, nearby }: { row: ResultRow; title: string; nearby: SpeedResult }) {
  const { language } = useLanguage();
  const state = STATE_LINES[row.result.state];
  const place = rowPlace(row, language);
  const line = place ?? (row.result.state === 'running' ? appWords('state.running') : null);
  const own = figuresOf(row.kind, row.result)[COLUMNS.length];
  const share = row.extra && row.result.state === 'finished' && nearby.state === 'finished' ? downloadShare(nearby, row.result) : null;
  return (
    <div
      data-slot="result-head"
      className="col-span-3 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:col-span-1 sm:flex-col sm:items-start"
    >
      <Text as="h3" weight="semibold" className="whitespace-nowrap">
        {title}
      </Text>
      {state ? (
        <Text size="xs" weight="medium" tone={state.tone}>
          {appWords(state.key)}
        </Text>
      ) : (
        line !== null && (
          <Text size="xs" tone="muted">
            {line}
          </Text>
        )
      )}
      {own && showsOwnFigure(row.result, own) && (
        <span className="flex flex-wrap gap-x-2 max-sm:ms-auto">
          <OwnFigure figure={own} result={row.result} />
          {share !== null && (
            <Text size="xs" tone="muted" className="whitespace-nowrap" data-slot="result-share">
              <NumberPhrase words={appWords} wordKey="result.share" values={{ value: formatNumber(share) }} />
            </Text>
          )}
        </span>
      )}
    </div>
  );
}

function FigureCell({
  figure,
  column,
  result,
  live,
  top,
}: {
  figure: Figure;
  column: Column;
  result: SpeedResult;
  live: boolean;
  /** The speed at the top of the graph; null draws none. A result with fewer than two readings gets none either. */
  top: number | null;
}) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <dt className="sr-only">
        {appWords(figure.labelKey)} {appWords(column.unitKey)}
      </dt>
      <dd className="flex w-full min-w-0 flex-col items-start gap-1.5">
        {figure.value === null ? (
          <Text size={column.size} weight={column.weight} tone="muted" strength={40}>
            <Missing result={result} />
          </Text>
        ) : (
          <Text size={column.size} weight={column.weight} numeric dir="ltr" tone={live ? 'primary-text' : undefined}>
            {formatFigure(figure.unit, figure.value)}
          </Text>
        )}
        {column.graph && top !== null && result[column.graph].length > 1 && (
          <SpeedGraph samples={result[column.graph]} top={top} size="sm" />
        )}
      </dd>
    </div>
  );
}

/**
 * Every server's result, one row each (nearby, the default country, then each added country), under one row of
 * labels that says each label once with its unit. The download is the largest number; jitter and data sent again sit
 * small under the server's name. While a test runs it fills in as each figure comes.
 */
export function ResultBoard({ run, live, compact = false }: ResultBoardProps) {
  const { language } = useLanguage();
  const rows = resultRows(run);
  const labels = figuresOf('nearby', run.nearby);
  const tops = {
    downloadSamples: topSpeed(...rows.map((row) => row.result.downloadSamples)),
    uploadSamples: topSpeed(...rows.map((row) => row.result.uploadSamples)),
  };

  return (
    <Stack gap="lg">
      <div data-slot="result-board" className={`${GRID} ${compact ? 'gap-y-3' : 'gap-y-4'}`}>
        {/* Each figure carries its own spoken label, so this visible row is for the eye only. */}
        <div aria-hidden="true" data-slot="result-labels" className={`${FULL_ROW} items-end`}>
          <div className="hidden sm:block" />
          {COLUMNS.map((column, index) => (
            <div key={labels[index]?.id} className="flex min-w-0 flex-col">
              <Text size="xs" weight="medium" tone="muted" className="whitespace-nowrap">
                {appWords(labels[index]?.labelKey ?? '')}
              </Text>
              <Text size="xs" tone="muted">
                {appWords(column.unitKey)}
              </Text>
            </div>
          ))}
        </div>
        {rows.map((row) => {
          const title = rowTitle(row, language);
          const figures = figuresOf(row.kind, row.result);
          return (
            <Fragment key={row.id}>
              <Separator className="col-span-3 sm:col-span-4" />
              <div data-slot="result-row" data-row={row.id} className={`${FULL_ROW} gap-y-2 sm:items-start`}>
                <RowHead row={row} title={title} nearby={run.nearby} />
                <dl className="col-span-3 grid grid-cols-subgrid items-start">
                  {COLUMNS.map((column, index) => {
                    const figure = figures[index];
                    return (
                      figure && (
                        <FigureCell
                          key={figure.id}
                          figure={figure}
                          column={column}
                          result={row.result}
                          live={live?.rowId === row.id && live.figure === figure.id}
                          top={column.graph && !compact ? tops[column.graph] : null}
                        />
                      )
                    );
                  })}
                </dl>
              </div>
            </Fragment>
          );
        })}
      </div>
      {rows.map((row) => {
        const { result } = row;
        if (result.state !== 'failed' || result.reason === null) return null;
        const title = rowTitle(row, language);
        return (
          <Alert key={row.id} tone="error">
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>{appWords(MESSAGE_KEYS[result.reason][row.kind], { country: title })}</AlertDescription>
          </Alert>
        );
      })}
    </Stack>
  );
}
