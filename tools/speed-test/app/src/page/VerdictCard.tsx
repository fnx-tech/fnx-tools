import { Badge, Button, Card, CardContent, copyToClipboard, Item, ItemContent, ItemTitle, Row, Stack, Text } from '@fenix/ui';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { appWords } from '../app/language/appWords';
import { useLanguage } from '../app/language/useLanguage';
import { formatNumber } from '../shared/formatNumber';
import { NumberPhrase } from '../shared/NumberPhrase';
import type { SpeedRun } from '../speed/runState';
import { resultText } from './resultText';
import { delayGap, downloadShare, type Fit, type Grade, gradeOf, type LineFigures, type UseKey, usesOf } from './verdict';

export interface VerdictCardProps {
  /** The comparison reads `nearby` and `abroad` (the default country) only; Copy result also takes every extra location. */
  run: Pick<SpeedRun, 'nearby' | 'abroad' | 'extras'>;
}

type BadgeTone = 'success' | 'warning' | 'error' | 'neutral';

const GRADES: Record<Grade, { tone: BadgeTone; key: string }> = {
  good: { tone: 'success', key: 'verdict.grade-good' },
  fair: { tone: 'warning', key: 'verdict.grade-fair' },
  poor: { tone: 'error', key: 'verdict.grade-poor' },
};

const FITS: Record<Fit, { tone: BadgeTone; key: string }> = {
  fine: { tone: 'success', key: 'fit.fine' },
  struggle: { tone: 'warning', key: 'fit.struggle' },
  'not-enough': { tone: 'error', key: 'fit.not-enough' },
  unknown: { tone: 'neutral', key: 'value.not-measured' },
};

const USES: ReadonlyArray<{ id: UseKey; key: string }> = [
  { id: 'video-call', key: 'use.video-call' },
  { id: 'hd-video', key: 'use.hd-video' },
  { id: 'ultra-video', key: 'use.ultra-video' },
  { id: 'games', key: 'use.games' },
];

function FigureLabel({ wordKey }: { wordKey: string }) {
  return (
    <Text size="xs" weight="medium" tone="muted">
      {appWords(wordKey)}
    </Text>
  );
}

/** The four uses, each with how the line copes, and which test they were judged on. */
function UsesList({ line, basisKey }: { line: LineFigures; basisKey: string }) {
  const fits = usesOf(line);
  return (
    <Stack gap="sm">
      <FigureLabel wordKey={basisKey} />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {USES.map((use) => {
          const fit = FITS[fits[use.id]];
          return (
            <li key={use.id} className="flex">
              <Item variant="outline" size="sm" className="w-full items-start">
                <ItemContent className="gap-1.5">
                  <ItemTitle>{appWords(use.key)}</ItemTitle>
                  <div>
                    <Badge tone={fit.tone}>{appWords(fit.key)}</Badge>
                  </div>
                </ItemContent>
              </Item>
            </li>
          );
        })}
      </ul>
    </Stack>
  );
}

/** The verdict on the default run: the abroad share of the nearby speed and the extra delay, the uses, or why there is no comparison; with Copy result. */
export function VerdictCard({ run }: VerdictCardProps) {
  const { nearby, abroad } = run;
  const { language } = useLanguage();
  const [copied, setCopied] = useState<boolean | null>(null);
  const share = nearby.state === 'finished' && abroad.state === 'finished' ? downloadShare(nearby, abroad) : null;
  const grade = share === null ? null : GRADES[gradeOf(share)];
  const gap = delayGap(nearby, abroad);
  const nearbyOnly = nearby.state === 'finished' && abroad.state === 'skipped';

  const copy = async () => {
    setCopied(await copyToClipboard(resultText(run, language, new Date())));
  };

  return (
    <Card>
      <CardContent className="gap-6 p-4 sm:p-6">
        {share !== null && grade !== null && (
          <div className="grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-2">
            <Stack gap="sm">
              <FigureLabel wordKey="verdict.share-label" />
              <Row gap="md" className="gap-y-2">
                <Text size="4xl" weight="bold" fluid={false} numeric>
                  <NumberPhrase words={appWords} wordKey="value.percent" values={{ value: formatNumber(share) }} />
                </Text>
                <Badge tone={grade.tone} size="lg">
                  {appWords(grade.key)}
                </Badge>
              </Row>
            </Stack>
            {gap !== null && (
              <Stack gap="sm">
                <FigureLabel wordKey="verdict.delay-label" />
                <Text size="2xl" weight="semibold" fluid={false} numeric>
                  {gap > 0 ? (
                    <NumberPhrase words={appWords} wordKey="value.ms" values={{ value: `+${formatNumber(gap)}` }} />
                  ) : (
                    appWords('verdict.delay-same')
                  )}
                </Text>
              </Stack>
            )}
          </div>
        )}
        {share === null && !nearbyOnly && (
          <Text as="p" tone="muted">
            {appWords('verdict.needs-both')}
          </Text>
        )}
        {share !== null && (
          <UsesList
            basisKey="verdict.uses-basis-abroad"
            line={{
              downloadMbps: abroad.downloadMbps,
              uploadMbps: abroad.uploadMbps,
              delayMs: abroad.delayMs,
              lossPercent: abroad.resentPercent,
            }}
          />
        )}
        {nearbyOnly && (
          <UsesList
            basisKey="verdict.uses-basis-nearby"
            line={{
              downloadMbps: nearby.downloadMbps,
              uploadMbps: nearby.uploadMbps,
              delayMs: nearby.delayMs,
            }}
          />
        )}
        <Row gap="md" className="gap-y-3">
          <Button type="button" size="xl" touch variant="outline" icon={Copy} onClick={copy}>
            {appWords('verdict.copy')}
          </Button>
          {copied !== null && (
            <Text as="p" role="status" size="sm" tone={copied ? 'muted' : 'status-error'}>
              {appWords(copied ? 'verdict.copied' : 'verdict.copy-failed')}
            </Text>
          )}
        </Row>
      </CardContent>
    </Card>
  );
}
