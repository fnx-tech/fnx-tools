import { Button, Card, CardContent, CardHeader, CardTitle, Dot, Row, Separator, Stack, Text } from '@fenix/ui';
import { useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { NotSupportedPanel, supportOf, usePageCleanup } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { THREE_SHORT, vibrate } from './buzz';
import { definition } from './definition';
import { vibrationWords as w } from './words';

/** What the visitor says about the last buzz: asked, felt it, did not, or the browser refused. */
type Felt = 'asked' | 'yes' | 'no' | 'refused';

/** iPadOS reports itself as a Mac; its touch screen tells it apart. */
function appleTouchDevice(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Buttons that make the device buzz, and one that stops it. */
export function VibrationPage() {
  const support = supportOf('vibrate');
  usePageCleanup(() => vibrate(0));

  const [started, setStarted] = useState(false);
  const [felt, setFelt] = useState<Felt | null>(null);

  if (support !== 'ok') {
    return (
      <Stack gap="md">
        <NotSupportedPanel icon={definition.icon} what={w('vibration.what')} reason={support} />
        {appleTouchDevice() && <Text as="p">{w('vibration.iphone')}</Text>}
      </Stack>
    );
  }

  const buzz = (pattern: number | number[]) => setFelt(vibrate(pattern) ? 'asked' : 'refused');
  const finish = () => {
    vibrate(0);
    setFelt(null);
    setStarted(false);
  };
  const stay = felt === 'no' || felt === 'refused';
  // The next thing to do: the answer while the question stands, otherwise the first buzz.
  const buzzVariant = felt === 'asked' ? 'outline' : undefined;

  return (
    <Stack gap="md">
      <Card>
        {started ? (
          <>
            <CardHeader
              actions={
                <Button type="button" variant="outline" onClick={finish}>
                  {appWords('shared.stop')}
                </Button>
              }
            >
              <CardTitle>
                <Row gap="sm">
                  <Dot tone="success" />
                  {w('vibration.ready')}
                </Row>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                <Button type="button" variant={buzzVariant} onClick={() => buzz(200)}>
                  {w('vibration.short')}
                </Button>
                <Button type="button" variant="outline" onClick={() => buzz(1000)}>
                  {w('vibration.long')}
                </Button>
                <Button type="button" variant="outline" onClick={() => buzz(THREE_SHORT)}>
                  {w('vibration.pattern')}
                </Button>
              </div>
              {felt === 'asked' && (
                <>
                  <Separator />
                  <Row gap="sm" className="flex-wrap">
                    <Text weight="medium">{w('vibration.ask')}</Text>
                    <Button type="button" onClick={() => setFelt('yes')}>
                      {w('vibration.yes')}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setFelt('no')}>
                      {w('vibration.no')}
                    </Button>
                  </Row>
                </>
              )}
              {felt === 'yes' && (
                <Text role="status" weight="medium">
                  {w('vibration.works')}
                </Text>
              )}
              {stay && (
                <>
                  <Separator />
                  <Stack gap="sm">
                    {felt === 'refused' && (
                      <Text role="status" tone="status-error">
                        {w('vibration.refused')}
                      </Text>
                    )}
                    <Text weight="medium">{w('vibration.reasons-intro')}</Text>
                    <ul className="list-disc ps-5">
                      <li>{w('vibration.reason-silent')}</li>
                      <li>{w('vibration.reason-saver')}</li>
                      <li>{w('vibration.reason-settings')}</li>
                    </ul>
                  </Stack>
                </>
              )}
            </CardContent>
          </>
        ) : (
          <CardContent>
            <TestStartPanel
              icon={definition.icon}
              title={w('vibration.start.title')}
              description={w('vibration.start.body')}
              onStart={() => setStarted(true)}
            />
          </CardContent>
        )}
      </Card>
    </Stack>
  );
}
