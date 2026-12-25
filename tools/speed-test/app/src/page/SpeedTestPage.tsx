import { Card, CardContent, Separator, Stack, Text } from '@fenix/ui';
import { useState } from 'react';
import { appWords } from '../app/language/appWords';
import { type UseSpeedRunReturn, useSpeedRun } from '../speed/useSpeedRun';
import { AboutSection } from './AboutSection';
import { FigureAnnouncer } from './FigureAnnouncer';
import { MoreLocation } from './MoreLocation';
import { ResultBoard } from './ResultBoard';
import { RunStage } from './RunStage';
import { liveTarget } from './resultFigures';
import { AgainRow, StartPanel } from './StartPanel';
import { loadChoices, saveChoices } from './savedChoices';
import { VerdictCard } from './VerdictCard';

export interface SpeedTestPageProps {
  /** The run and its buttons; the real hook's when omitted. Tests pass a fake. */
  speed?: UseSpeedRunReturn;
}

function SpeedTestView({ speed }: { speed: UseSpeedRunReturn }) {
  const { run, start, startExtra, stop } = speed;
  const [choices, setChoices] = useState(loadChoices);
  const running = run.status === 'running';
  // The default run is over once anything but itself is or was the latest action.
  const defaultEnded = run.status !== 'idle' && !(running && run.extraCountry === null);
  const offerMore = defaultEnded && run.abroad.state !== 'skipped';

  const change = (next: typeof choices) => {
    setChoices(next);
    saveChoices(next);
  };
  const changeSkip = (skipAbroad: boolean) => change({ ...choices, skipAbroad });
  const startRun = () => start({ skipAbroad: choices.skipAbroad });

  return (
    <Stack gap="lg">
      <Card>
        <CardContent className="gap-6 p-4 sm:p-6">
          {/* Names the card for a reader moving by headings; "About this test" below is drawn as an h3. */}
          <Text as="h2" className="sr-only">
            {appWords('start.heading')}
          </Text>
          {run.status === 'idle' ? (
            <StartPanel skipAbroad={choices.skipAbroad} onSkipAbroadChange={changeSkip} onStart={startRun} />
          ) : (
            <>
              <ResultBoard run={run} live={liveTarget(run)} compact={running} />
              {running && <RunStage run={run} onStop={stop} />}
              {offerMore && (
                <>
                  <Separator />
                  <MoreLocation
                    country={choices.country}
                    onCountryChange={(country) => change({ ...choices, country })}
                    onRun={() => startExtra(choices.country)}
                    disabled={running}
                  />
                </>
              )}
              {!running && (
                <>
                  <Separator />
                  <AgainRow checked={choices.skipAbroad} onCheckedChange={changeSkip} onStart={startRun} />
                </>
              )}
              <FigureAnnouncer run={run} />
            </>
          )}
        </CardContent>
      </Card>
      {defaultEnded && run.abroad.state !== 'running' && <VerdictCard run={run} />}
      <AboutSection />
    </Stack>
  );
}

function LiveSpeedTestPage() {
  return <SpeedTestView speed={useSpeedRun()} />;
}

/** The whole page: one card that starts the test, shows it running and keeps every result; the verdict; the folded "About this test". */
export function SpeedTestPage({ speed }: SpeedTestPageProps) {
  return speed ? <SpeedTestView speed={speed} /> : <LiveSpeedTestPage />;
}
