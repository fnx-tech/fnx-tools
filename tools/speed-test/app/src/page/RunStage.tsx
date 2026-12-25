import { Button, Progress, Row, Stack, Text } from '@fenix/ui';
import { Square } from 'lucide-react';
import { appWords } from '../app/language/appWords';
import { useLanguage } from '../app/language/useLanguage';
import type { SpeedRun } from '../speed/runState';
import { figureValue, rowPlace, stepText } from './liveWords';
import { liveTarget, resultRows, rowTitle } from './resultFigures';
import { SpeedGauge } from './SpeedGauge';

export interface RunStageProps {
  run: SpeedRun;
  onStop: () => void;
}

const FIGURE_LABELS = { download: 'result.download', upload: 'result.upload', delay: 'result.delay' } as const;

/** While a test runs: the dial with the live figure, the server it is measured against, the progress bar and Stop. */
export function RunStage({ run, onStop }: RunStageProps) {
  const { language } = useLanguage();
  const rows = resultRows(run);
  const target = liveTarget(run);
  const row = rows.find((entry) => (target ? entry.id === target.rowId : entry.result.state === 'running')) ?? rows[0];
  const title = row ? rowTitle(row, language) : '';
  const place = row ? rowPlace(row, language) : null;
  const figure = target?.figure ?? null;

  return (
    <Stack gap="md">
      <Stack gap="sm">
        <SpeedGauge
          value={figure !== null && row ? figureValue(row.result, figure) : null}
          unit={figure === 'delay' ? 'ms' : 'mbps'}
          label={figure !== null ? appWords(FIGURE_LABELS[figure]) : appWords(target ? 'gauge.locate' : 'step.working')}
        />
        <Row gap="sm" className="justify-center gap-y-0">
          <Text weight="semibold">{title}</Text>
          {place !== null && (
            <Text size="sm" tone="muted">
              {place}
            </Text>
          )}
        </Row>
        <Text as="p" role="status" className="sr-only">
          {stepText(target, title)}
        </Text>
      </Stack>
      <div className="flex items-center gap-4">
        <Progress value={run.progress * 100} aria-label={appWords('start.progress-label')} className="flex-1" />
        <Button type="button" size="xl" touch variant="outline" icon={Square} onClick={onStop}>
          {appWords('start.stop')}
        </Button>
      </div>
    </Stack>
  );
}
