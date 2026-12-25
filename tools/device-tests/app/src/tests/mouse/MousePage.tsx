import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Outline, Separator, Stack, Text } from '@fenix/ui';
import { NumberPhrase } from '../../shared';
import { ButtonCountTable } from './ButtonCountTable';
import { MouseDrawing } from './MouseDrawing';
import { PointerTrail } from './PointerTrail';
import { useMouseTest } from './useMouseTest';
import { WheelReadout } from './WheelReadout';
import { mouseWords } from './words';

/** The mouse and touchpad test: needs no permission, so it listens as soon as the page opens, inside the test area only. */
export function MousePage() {
  const test = useMouseTest();
  return (
    <Stack gap="md">
      <Card>
        <CardHeader
          actions={
            <Button type="button" variant="outline" onClick={test.reset}>
              {mouseWords('mouse.reset')}
            </Button>
          }
        >
          <CardTitle>{mouseWords('mouse.live.title')}</CardTitle>
          <CardDescription>{mouseWords('mouse.live.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Outline
            line="dashed"
            ref={test.areaRef}
            role="application"
            aria-label={mouseWords('mouse.area')}
            onPointerDown={test.onPointerDown}
            onPointerMove={test.onPointerMove}
            onPointerUp={test.onPointerUp}
            onPointerCancel={test.onPointerUp}
            className="relative flex min-h-64 touch-none select-none items-center justify-center"
          >
            <PointerTrail points={test.trail} />
            <MouseDrawing held={test.held} />
          </Outline>
          <Separator />
          <Text as="h2" weight="medium">
            {mouseWords('mouse.counts.title')}
          </Text>
          <ButtonCountTable counts={test.counts} />
          <Separator />
          <Text as="h2" weight="medium">
            {mouseWords('mouse.wheel.title')}
          </Text>
          <WheelReadout counts={test.wheelCounts} last={test.lastWheel} />
          <Separator />
          <Text as="h2" weight="medium">
            {mouseWords('mouse.speed.title')}
          </Text>
          {test.doubleClickMs === null ? (
            <Text tone="muted">{mouseWords('mouse.speed.hint')}</Text>
          ) : (
            <Text size="2xl" weight="semibold" numeric>
              <NumberPhrase words={mouseWords} wordKey="mouse.speed.ms" values={{ ms: test.doubleClickMs }} />
            </Text>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
