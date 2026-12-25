import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  copyToClipboard,
  Dot,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Row,
  Separator,
  Stack,
  Switch,
  Text,
} from '@fenix/ui';
import { Copy, RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { formatNumber, NotSupportedPanel, NumberPhrase, PermissionRefusedPanel, supportOf, usePageCleanup } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { definition } from './definition';
import { metresBetween } from './distance';
import { FixPlot, type PlottedFix } from './FixPlot';
import { LocationReadout } from './LocationReadout';
import { type Failure, failureOf, requestOptions, type SourceGuess, sourceGuess } from './positionRequest';
import { locationWords as w } from './words';

// No time limit: a device standing still gets no new position, and the limit would then report a timeout on and on.
const followOptions = (highAccuracy: boolean): PositionOptions => ({ enableHighAccuracy: highAccuracy, maximumAge: 0 });

/** Past this many the oldest after the first are dropped; the first stays because it is the plot's centre. */
const MAX_PLOTTED = 300;

const SOURCE_WORDS: Record<SourceGuess, string> = {
  satellite: 'location.source.satellite',
  'wifi-or-towers': 'location.source.wifi-or-towers',
  'network-address': 'location.source.network-address',
};

interface Reading {
  coords: GeolocationCoordinates;
  /** When the device took the fix, in milliseconds since 1970. */
  timestamp: number;
  /** Whether high accuracy was asked for when this fix was requested. */
  highAccuracy: boolean;
  /** Milliseconds from Start to this answer; null for readings that come from following. */
  tookMs: number | null;
}

/** A reading the device did not give (null, or NaN such as a heading while standing still) is null. */
function given(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

function clockTime(milliseconds: number): string {
  const at = new Date(milliseconds);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}

/** Asks once or keeps following the device's position and shows what the browser reports. */
export function LocationPage() {
  const support = supportOf('geolocation');
  const [reading, setReading] = useState<Reading | null>(null);
  const [fixes, setFixes] = useState<PlottedFix[]>([]);
  const [asking, setAsking] = useState(false);
  const [following, setFollowing] = useState(false);
  const [highAccuracy, setHighAccuracy] = useState(true);
  const [moved, setMoved] = useState<number | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const firstFollowed = useRef<GeolocationCoordinates | null>(null);
  const fixCount = useRef(0);
  // A newer ask or a stop invalidates an older answer still on its way.
  const asked = useRef(0);
  const followId = useId();
  const accuracyId = useId();

  const hasReading = reading !== null;
  useEffect(() => {
    if (!hasReading) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasReading]);

  const clearWatch = () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  };
  const stopFollowing = () => {
    clearWatch();
    firstFollowed.current = null;
    setFollowing(false);
  };
  const stop = () => {
    asked.current += 1;
    setAsking(false);
    setFailure(null);
    stopFollowing();
  };
  const stopAndClear = () => {
    stop();
    setReading(null);
    setFixes([]);
    setMoved(null);
  };
  usePageCleanup(stop);

  if (support !== 'ok') return <NotSupportedPanel icon={definition.icon} what={w('location.what-missing')} reason={support} />;

  const fail = (error: GeolocationPositionError) => {
    setFailure(failureOf(error));
  };

  const addFix = (position: GeolocationPosition, high: boolean, tookMs: number | null) => {
    fixCount.current += 1;
    const plotted: PlottedFix = { id: fixCount.current, coords: position.coords };
    setFixes((earlier) => {
      const all = [...earlier, plotted];
      return all.length > MAX_PLOTTED ? [all[0] ?? plotted, ...all.slice(all.length - MAX_PLOTTED + 1)] : all;
    });
    setReading({ coords: position.coords, timestamp: position.timestamp, highAccuracy: high, tookMs });
  };

  const start = (high = highAccuracy) => {
    asked.current += 1;
    const ticket = asked.current;
    const startedAt = performance.now();
    setFailure(null);
    setCopied(null);
    setAsking(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (ticket !== asked.current) return;
        setAsking(false);
        addFix(position, high, Math.round(performance.now() - startedAt));
      },
      (error) => {
        if (ticket !== asked.current) return;
        setAsking(false);
        fail(error);
      },
      requestOptions(high),
    );
  };

  const watch = (high: boolean) => {
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const first = firstFollowed.current ?? position.coords;
        firstFollowed.current = first;
        setMoved(metresBetween(first, position.coords));
        addFix(position, high, null);
        setFailure(null);
      },
      (error) => {
        fail(error);
        if (error.code === 1) stopFollowing();
      },
      followOptions(high),
    );
  };

  const follow = (on: boolean) => {
    if (!on) {
      stopFollowing();
      return;
    }
    asked.current += 1;
    setAsking(false);
    setFailure(null);
    setMoved(null);
    setFixes([]);
    setFollowing(true);
    watch(highAccuracy);
  };

  const changeAccuracy = (on: boolean) => {
    setHighAccuracy(on);
    if (following) {
      clearWatch();
      watch(on);
    } else if (reading) {
      start(on);
    }
  };

  const coords = reading?.coords;
  const coordinates = coords ? `${formatNumber(coords.latitude, { decimals: 6 })}, ${formatNumber(coords.longitude, { decimals: 6 })}` : '';

  const copy = async () => {
    setCopied(await copyToClipboard(coordinates));
  };

  const metres = (value: number | null, decimals?: number): ReactNode =>
    value === null ? (
      w('location.empty')
    ) : (
      <NumberPhrase
        words={w}
        wordKey="location.metres"
        values={{ value: decimals === undefined ? value : formatNumber(value, { decimals }) }}
      />
    );
  const ltr = (text: string) => <bdi dir="ltr">{text}</bdi>;

  const showPlot = fixes.length >= 2 || (following && fixes.length >= 1);

  const running = asking || following || reading !== null;
  const statusTitle = asking ? w('location.asking') : following ? w('location.status.following') : w('location.status.found');

  return (
    <Stack gap="md">
      {failure !== null && failure !== 'refused' && (
        <Alert tone="error">
          <AlertDescription>{w(failure === 'timeout' ? 'location.timeout' : 'location.unavailable')}</AlertDescription>
        </Alert>
      )}
      <Card>
        {running && failure !== 'refused' ? (
          <>
            <CardHeader
              actions={
                <Button type="button" variant="outline" onClick={stopAndClear}>
                  {appWords('shared.stop')}
                </Button>
              }
            >
              <CardTitle>
                <Row gap="sm">
                  <Dot tone="success" />
                  <Text as="span" role="status">
                    {statusTitle}
                  </Text>
                </Row>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {showPlot && (
                <>
                  <Text weight="medium">{w('location.plot-title')}</Text>
                  <FixPlot fixes={fixes} />
                </>
              )}
              <Separator />
              <Row gap="sm">
                <Button type="button" variant="outline" icon={RefreshCw} disabled={following} onClick={() => start()}>
                  {w('location.again')}
                </Button>
              </Row>
            </CardContent>
          </>
        ) : (
          <CardContent>
            {failure === 'refused' ? (
              <PermissionRefusedPanel what={w('location.what')} onRetry={() => start()} />
            ) : (
              <TestStartPanel
                icon={definition.icon}
                title={w('location.start.title')}
                description={w('location.start.body')}
                busy={asking}
                onStart={() => start()}
              />
            )}
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{w('location.setup.title')}</CardTitle>
          <CardDescription>{w('location.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <FieldSet>
              <FieldLegend variant="label">{w('location.setup.choices')}</FieldLegend>
              <Field orientation="horizontal">
                <FieldLabel htmlFor={followId}>{w('location.follow')}</FieldLabel>
                <Switch id={followId} checked={following} onCheckedChange={follow} />
              </Field>
              <Field orientation="horizontal">
                <FieldLabel htmlFor={accuracyId}>{w('location.high-accuracy')}</FieldLabel>
                <Switch id={accuracyId} checked={highAccuracy} onCheckedChange={changeAccuracy} />
              </Field>
            </FieldSet>
          </FieldGroup>
        </CardContent>
      </Card>

      {coords && reading && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{w('location.group.position')}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <LocationReadout label={w('location.latitude')} value={ltr(formatNumber(coords.latitude, { decimals: 6 }))} />
                <LocationReadout label={w('location.longitude')} value={ltr(formatNumber(coords.longitude, { decimals: 6 }))} />
                <LocationReadout label={w('location.altitude')} value={metres(given(coords.altitude))} />
                <LocationReadout label={w('location.altitude-accuracy')} value={metres(given(coords.altitudeAccuracy))} />
              </dl>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" icon={Copy} onClick={copy}>
                  {w('location.copy')}
                </Button>
                {copied !== null && (
                  <Text as="span" role="status">
                    {w(copied ? 'location.copied' : 'location.copy-failed')}
                  </Text>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{w('location.group.accuracy')}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <LocationReadout label={w('location.accuracy')} value={metres(coords.accuracy)} />
                <LocationReadout label={w('location.high-asked')} value={w(reading.highAccuracy ? 'location.yes' : 'location.no')} />
                <LocationReadout label={w('location.source')} value={w(SOURCE_WORDS[sourceGuess(coords.accuracy)])} />
              </dl>
              <Text as="p" tone="muted" size="sm">
                {w('location.source-help')}
              </Text>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{w('location.group.movement')}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <LocationReadout
                  label={w('location.speed')}
                  value={
                    given(coords.speed) === null ? (
                      w('location.empty')
                    ) : (
                      <NumberPhrase
                        words={w}
                        wordKey="location.speed-value"
                        values={{ value: formatNumber(given(coords.speed) ?? 0, { decimals: 1 }) }}
                      />
                    )
                  }
                />
                <LocationReadout
                  label={w('location.heading')}
                  value={
                    given(coords.heading) === null ? (
                      w('location.empty')
                    ) : (
                      <NumberPhrase words={w} wordKey="location.degrees" values={{ value: given(coords.heading) ?? 0 }} />
                    )
                  }
                />
                {following && moved !== null && <LocationReadout label={w('location.moved')} value={metres(moved)} />}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{w('location.group.timing')}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <LocationReadout
                  label={w('location.took')}
                  value={
                    reading.tookMs === null ? (
                      w('location.empty')
                    ) : (
                      <NumberPhrase words={w} wordKey="location.ms" values={{ value: reading.tookMs }} />
                    )
                  }
                />
                <LocationReadout label={w('location.fix-time')} value={ltr(clockTime(reading.timestamp))} />
                <LocationReadout
                  label={w('location.age')}
                  value={
                    <NumberPhrase
                      words={w}
                      wordKey="location.seconds"
                      values={{ value: Math.max(0, Math.round((now - reading.timestamp) / 1000)) }}
                    />
                  }
                />
              </dl>
            </CardContent>
          </Card>
        </>
      )}
    </Stack>
  );
}
