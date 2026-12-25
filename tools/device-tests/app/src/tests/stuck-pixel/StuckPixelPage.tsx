import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dot,
  Field,
  FieldGroup,
  FieldLabel,
  FieldSet,
  Label,
  RadioGroup,
  RadioGroupItem,
  Slider,
  Stack,
  Text,
} from '@fenix/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { appWords } from '../../app/language/appWords';
import { formatNumber, NumberPhrase, StartStopButton, supportOf, usePageCleanup } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { definition } from './definition';
import { Flasher } from './Flasher';
import { FLASH_COLOURS } from './flashColours';
import { stuckPixelWords as w } from './words';

type Mode = 'square' | 'whole';
type Kind = 'flashing' | 'solid';

const DEFAULT_SPEED = 20;

// iPhone Safari has no Fullscreen API on elements; the browser bars stay over the screen.
function lacksFullscreen(): boolean {
  return typeof HTMLElement.prototype.requestFullscreen !== 'function';
}

function runTime(seconds: number): string {
  return `${formatNumber(Math.floor(seconds / 60))}:${formatNumber(seconds % 60).padStart(2, '0')}`;
}

/** Flashes pure colours over a stuck pixel, behind a seizure warning the visitor must accept first. */
export function StuckPixelPage() {
  const agreeId = useId();
  const speedId = useId();
  const modeId = useId();
  const kindId = useId();
  const [agreed, setAgreed] = useState(false);
  const [mode, setMode] = useState<Mode>('square');
  const [kind, setKind] = useState<Kind>('flashing');
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [running, setRunning] = useState(false);
  const [colourIndex, setColourIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);
  // The browser refused the whole-screen request: the colour runs in the dialog instead.
  const [fullscreenDenied, setFullscreenDenied] = useState(false);
  const startedAt = useRef(0);
  const lock = useRef<WakeLockSentinel | null>(null);
  // Bumped on every start and stop, so a wake lock or full screen granted after its run ended is let go at once.
  const run = useRef(0);
  const colourRef = useRef<HTMLDivElement | null>(null);

  const stop = () => {
    run.current += 1;
    void lock.current?.release().catch(() => undefined);
    lock.current = null;
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    setRunning(false);
  };

  const start = () => {
    const noFullscreen = lacksFullscreen();
    run.current += 1;
    const thisRun = run.current;
    setColourIndex(0);
    setSeconds(0);
    setFullscreenDenied(false);
    startedAt.current = Date.now();
    // The colour element must exist before it is asked for full screen, inside the press.
    flushSync(() => setRunning(true));
    if (mode === 'whole' && !noFullscreen) {
      void colourRef.current
        ?.requestFullscreen?.()
        .then(() => {
          if (run.current !== thisRun && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
        })
        .catch(() => {
          if (run.current === thisRun) setFullscreenDenied(true);
        });
    }
    if (supportOf('wakeLock') === 'ok') {
      navigator.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (run.current === thisRun) lock.current = sentinel;
          else void sentinel.release();
        })
        .catch(() => undefined);
    }
  };

  const step = (by: number) => setColourIndex((index) => (index + by + FLASH_COLOURS.length) % FLASH_COLOURS.length);

  usePageCleanup(stop);

  useEffect(() => {
    if (!running || kind === 'solid') return;
    const flash = window.setInterval(() => setColourIndex((index) => index + 1), 1000 / speed);
    return () => window.clearInterval(flash);
  }, [running, speed, kind]);

  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => window.clearInterval(tick);
  }, [running]);

  const noFullscreen = lacksFullscreen();
  const framed = noFullscreen || fullscreenDenied;

  // The listeners always call the latest stop, so they need not be re-attached when it changes.
  const latestStop = useRef(stop);
  useEffect(() => {
    latestStop.current = stop;
  });

  useEffect(() => {
    if (!running) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latestStop.current();
      if (kind !== 'solid') return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') setColourIndex((index) => (index + 1) % FLASH_COLOURS.length);
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        setColourIndex((index) => (index - 1 + FLASH_COLOURS.length) % FLASH_COLOURS.length);
      }
    };
    // The browser leaves full screen by itself on Escape or a swipe; the run ends with it.
    const handleFullscreen = () => {
      if (mode === 'whole' && !framed && !document.fullscreenElement) latestStop.current();
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('fullscreenchange', handleFullscreen);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('fullscreenchange', handleFullscreen);
    };
  }, [running, kind, mode, framed]);

  const timer = (
    <Text as="span">
      {w('stuck-pixel.time')} <bdi dir="ltr">{runTime(seconds)}</bdi>
    </Text>
  );
  const whole = mode === 'whole';
  const solid = kind === 'solid';
  const hint = w(solid ? 'stuck-pixel.how-to-step' : 'stuck-pixel.how-to-stop');

  return (
    <Stack gap="md">
      <Alert tone="warning">
        <AlertTitle>{w('stuck-pixel.warning.title')}</AlertTitle>
        <AlertDescription>{w('stuck-pixel.warning.body')}</AlertDescription>
      </Alert>
      <Field orientation="horizontal">
        <Checkbox id={agreeId} checked={agreed} disabled={running} onCheckedChange={(on) => setAgreed(on === true)} />
        <Label htmlFor={agreeId}>{w('stuck-pixel.warning.agree')}</Label>
      </Field>
      {whole && noFullscreen && (
        <Alert tone="warning">
          <AlertDescription>{w('stuck-pixel.no-fullscreen')}</AlertDescription>
        </Alert>
      )}
      <Card>
        {running ? (
          <>
            <CardHeader
              actions={
                whole ? undefined : (
                  <Button type="button" variant="outline" onClick={stop}>
                    {appWords('shared.stop')}
                  </Button>
                )
              }
            >
              <CardTitle>
                <Dot tone="success" /> {w('stuck-pixel.running')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!whole && timer}
              <Text tone="muted">{hint}</Text>
            </CardContent>
          </>
        ) : (
          <CardContent>
            {/* A disabled fieldset disables the shared start button, which has no disabled prop of its own. */}
            <FieldSet disabled={!agreed}>
              <TestStartPanel
                icon={definition.icon}
                title={w('stuck-pixel.start.title')}
                description={w('stuck-pixel.start.body')}
                onStart={start}
              />
            </FieldSet>
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{w('stuck-pixel.setup.title')}</CardTitle>
          <CardDescription>{w('stuck-pixel.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel id={kindId}>{w('stuck-pixel.kind')}</FieldLabel>
              <RadioGroup
                aria-labelledby={kindId}
                value={kind}
                disabled={running}
                onValueChange={(value) => setKind(value === 'solid' ? 'solid' : 'flashing')}
              >
                <Field orientation="horizontal">
                  <RadioGroupItem id={`${kindId}-flashing`} value="flashing" />
                  <Label htmlFor={`${kindId}-flashing`}>{w('stuck-pixel.kind.flashing')}</Label>
                </Field>
                <Field orientation="horizontal">
                  <RadioGroupItem id={`${kindId}-solid`} value="solid" />
                  <Label htmlFor={`${kindId}-solid`}>{w('stuck-pixel.kind.solid')}</Label>
                </Field>
              </RadioGroup>
            </Field>
            <Field>
              <FieldLabel id={modeId}>{w('stuck-pixel.mode')}</FieldLabel>
              <RadioGroup
                aria-labelledby={modeId}
                value={mode}
                disabled={running}
                onValueChange={(value) => setMode(value === 'whole' ? 'whole' : 'square')}
              >
                <Field orientation="horizontal">
                  <RadioGroupItem id={`${modeId}-square`} value="square" />
                  <Label htmlFor={`${modeId}-square`}>{w('stuck-pixel.mode.square')}</Label>
                </Field>
                <Field orientation="horizontal">
                  <RadioGroupItem id={`${modeId}-whole`} value="whole" />
                  <Label htmlFor={`${modeId}-whole`}>{w('stuck-pixel.mode.whole')}</Label>
                </Field>
              </RadioGroup>
            </Field>
            {!solid && (
              <Field>
                <FieldLabel id={speedId}>{w('stuck-pixel.speed')}</FieldLabel>
                <Slider
                  min={2}
                  max={60}
                  step={1}
                  value={[speed]}
                  onValueChange={([next]) => setSpeed(next ?? speed)}
                  aria-labelledby={speedId}
                  aria-valuetext={w('stuck-pixel.speed.value', { count: formatNumber(speed) })}
                />
                <Text as="span">
                  <NumberPhrase words={w} wordKey="stuck-pixel.speed.value" values={{ count: speed }} />
                </Text>
              </Field>
            )}
            <Text as="p" tone="muted">
              {w(solid ? 'stuck-pixel.length-solid' : 'stuck-pixel.length')}
            </Text>
          </FieldGroup>
        </CardContent>
      </Card>
      {running && (
        <Flasher colourIndex={colourIndex} whole={whole} colourRef={colourRef} framed={framed} onStep={solid ? () => step(1) : undefined}>
          <StartStopButton running onStart={start} onStop={stop} />
          {timer}
        </Flasher>
      )}
    </Stack>
  );
}
