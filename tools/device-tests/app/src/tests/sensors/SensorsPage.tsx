import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dot,
  Empty,
  Row,
  RowItem,
  Stack,
  TableCell,
  type TableGroup,
  TableView,
  type TableViewRowProps,
  Text,
} from '@fenix/ui';
import { useRef, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { formatNumber, NotSupportedPanel, PermissionRefusedPanel, supportOf, usePageCleanup } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { BubbleLevel } from './BubbleLevel';
import { definition } from './definition';
import { type ExtraReading, type ExtraSensorId, startExtraSensors } from './extraSensors';
import { askPermission, compassPoint, hasValue, headingOf, NO_READINGS_MS } from './motionEvents';
import { sensorsWords as w } from './words';

type Triple = { x: number | null; y: number | null; z: number | null };

interface Readings {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  acceleration: Triple | null;
  withGravity: Triple | null;
  rotation: { alpha: number | null; beta: number | null; gamma: number | null } | null;
  interval: number | null;
  heading: number | null;
}

const EMPTY: Readings = {
  alpha: null,
  beta: null,
  gamma: null,
  acceleration: null,
  withGravity: null,
  rotation: null,
  interval: null,
  heading: null,
};

function format(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return w('sensors.empty');
  return formatNumber(value, { maxDecimals: 1 });
}

/** A reading with its unit; nothing to put a unit on when no number arrived. */
function withUnit(text: string, unitKey: string, values: (number | null | undefined)[]): string {
  return values.some((value) => typeof value === 'number' && Number.isFinite(value)) ? `${text} ${w(unitKey)}` : text;
}

/** An angle with its degree sign, no space. */
function degrees(value: number | null): string {
  return value === null || !Number.isFinite(value) ? format(value) : `${format(value)}${w('sensors.unit-degrees')}`;
}

/** Words key of the unit an extra sensor's row label does not already carry. */
const UNIT_OF: Partial<Record<ExtraSensorId, string>> = {
  Magnetometer: 'sensors.unit-magnetic',
};

/** One line of the readings table; `missing` draws the sensor's not-available line across both columns. */
interface Readout {
  id: string;
  label: string;
  value: string;
  missing?: boolean;
}

/** Numbers read left to right in every language. */
function ReadoutRow({ data }: TableViewRowProps<Readout>) {
  if (data.missing) {
    return (
      <RowItem>
        <TableCell colSpan={2}>
          <Text size="sm" tone="muted">
            {w('sensors.extra-missing', { name: data.label })}
          </Text>
        </TableCell>
      </RowItem>
    );
  }
  return (
    <RowItem>
      <TableCell>
        <Text size="sm" tone="muted">
          {data.label}
        </Text>
      </TableCell>
      <TableCell>
        <Text size="sm" weight="semibold" numeric dir="ltr">
          <span data-testid="value">{data.value}</span>
        </Text>
      </TableCell>
    </RowItem>
  );
}

/** Live readouts of orientation, motion and the extra sensors this browser has, after a Start tap. */
export function SensorsPage() {
  const [running, setRunning] = useState(false);
  const [refused, setRefused] = useState(false);
  const [readings, setReadings] = useState<Readings>(EMPTY);
  const [heard, setHeard] = useState(true);
  const [noCompass, setNoCompass] = useState(false);
  const [extras, setExtras] = useState<Partial<Record<ExtraSensorId, ExtraReading>>>({});
  const [asking, setAsking] = useState(false);
  // Stays true after Stop so the last readings remain on screen.
  const [started, setStarted] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  // Bumped by every Start and Stop; a permission answer that arrives after it moved is dropped.
  const requestRef = useRef(0);

  const stop = () => {
    requestRef.current += 1;
    setAsking(false);
    stopRef.current?.();
    stopRef.current = null;
    setRunning(false);
  };
  usePageCleanup(stop);

  const orientationSupport = supportOf('deviceOrientation');
  const motionSupport = supportOf('deviceMotion');
  if (orientationSupport !== 'ok' && motionSupport !== 'ok') {
    return (
      <NotSupportedPanel
        icon={definition.icon}
        what={w('sensors.what')}
        reason={orientationSupport === 'needs-https' ? 'needs-https' : motionSupport}
      />
    );
  }

  const start = async () => {
    const request = ++requestRef.current;
    setAsking(true);
    const allowed = await askPermission();
    if (request !== requestRef.current) return;
    setAsking(false);
    if (!allowed) {
      setRefused(true);
      return;
    }
    setRefused(false);
    setReadings(EMPTY);
    setExtras({});
    setHeard(true);
    setNoCompass(false);
    let seen = false;
    let compassSeen = false;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (!hasValue(event.alpha, event.beta, event.gamma)) return;
      seen = true;
      setHeard(true);
      const heading = headingOf(event);
      if (heading !== null) compassSeen = true;
      setReadings((now) => ({ ...now, alpha: event.alpha, beta: event.beta, gamma: event.gamma, heading: heading ?? now.heading }));
    };
    const onAbsolute = (event: DeviceOrientationEvent) => {
      const heading = headingOf(event);
      if (heading === null) return;
      compassSeen = true;
      setReadings((now) => ({ ...now, heading }));
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const { acceleration: a, accelerationIncludingGravity: g, rotationRate: r } = event;
      if (!hasValue(a?.x, a?.y, a?.z, g?.x, g?.y, g?.z, r?.alpha, r?.beta, r?.gamma)) return;
      seen = true;
      setHeard(true);
      setReadings((now) => ({
        ...now,
        acceleration: event.acceleration,
        withGravity: event.accelerationIncludingGravity,
        rotation: event.rotationRate,
        interval: event.interval,
      }));
    };
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('deviceorientationabsolute', onAbsolute as EventListener);
    const timer = window.setTimeout(() => {
      if (!seen) setHeard(false);
      if (!compassSeen) setNoCompass(true);
    }, NO_READINGS_MS);
    const stopExtras = startExtraSensors((id, reading) => setExtras((now) => ({ ...now, [id]: reading })));
    stopRef.current = () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('deviceorientationabsolute', onAbsolute as EventListener);
      window.clearTimeout(timer);
      stopExtras();
    };
    setStarted(true);
    setRunning(true);
  };

  const triple = (id: string, label: string, value: Triple | null): Readout => ({
    id,
    label,
    value: `${format(value?.x)}, ${format(value?.y)}, ${format(value?.z)}`,
  });

  const extraRow = (id: ExtraSensorId, label: string): Readout => {
    const reading = extras[id];
    if (!(id in window)) return { id, label, value: '', missing: true };
    if (reading === undefined) return { id, label, value: w('sensors.empty') };
    const text = reading.map(format).join(', ');
    const unit = UNIT_OF[id];
    return { id, label, value: unit ? withUnit(text, unit, reading) : text };
  };

  const compass =
    readings.heading === null
      ? w(noCompass ? 'sensors.compass-none' : 'sensors.empty')
      : `${formatNumber(readings.heading)}${w('sensors.unit-degrees')} ${w(`sensors.point.${compassPoint(readings.heading)}`)}`;

  const groups: TableGroup<Readout>[] = [
    {
      key: 'orientation',
      separator: w('sensors.orientation'),
      items: [
        { id: 'alpha', label: w('sensors.alpha'), value: degrees(readings.alpha) },
        { id: 'beta', label: w('sensors.beta'), value: degrees(readings.beta) },
        { id: 'gamma', label: w('sensors.gamma'), value: degrees(readings.gamma) },
        { id: 'compass', label: w('sensors.compass'), value: compass },
      ],
    },
    {
      key: 'motion',
      separator: w('sensors.motion'),
      items: [
        triple('acceleration', w('sensors.acceleration'), readings.acceleration),
        triple('with-gravity', w('sensors.with-gravity'), readings.withGravity),
        {
          id: 'rotation',
          label: w('sensors.rotation'),
          value: `${format(readings.rotation?.alpha)}, ${format(readings.rotation?.beta)}, ${format(readings.rotation?.gamma)}`,
        },
        { id: 'interval', label: w('sensors.interval'), value: format(readings.interval) },
      ],
    },
    {
      key: 'extras',
      separator: w('sensors.extras'),
      items: [extraRow('AmbientLightSensor', w('sensors.ambient-light')), extraRow('Magnetometer', w('sensors.magnetometer'))],
    },
  ];

  return (
    <Stack gap="md">
      <Card>
        {running ? (
          <>
            <CardHeader
              actions={
                <Button type="button" variant="outline" onClick={stop}>
                  {appWords('shared.stop')}
                </Button>
              }
            >
              <CardTitle>
                <Row gap="sm">
                  <Dot tone="success" />
                  {w('sensors.status.live')}
                </Row>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!heard && <Empty look="line" kind="no-data" role="status" title={w('sensors.no-readings')} />}
              <div className="flex justify-center">
                <BubbleLevel beta={readings.beta} gamma={readings.gamma} label={w('sensors.level')} />
              </div>
            </CardContent>
          </>
        ) : (
          <CardContent>
            {refused ? (
              <PermissionRefusedPanel what={w('sensors.what')} onRetry={start} />
            ) : (
              <TestStartPanel
                icon={definition.icon}
                title={w('sensors.start.title')}
                description={w('sensors.start.body')}
                busy={asking}
                onStart={start}
              />
            )}
          </CardContent>
        )}
      </Card>
      {started && (
        <Card>
          <CardContent>
            {/* The group rows name what each value is, so the table has no header row of its own. */}
            <TableView
              headers={[
                { key: 'reading', label: null, sortable: false },
                { key: 'value', label: null, sortable: false },
              ]}
              data={groups.flatMap((group) => group.items)}
              groups={groups}
              RowComponent={ReadoutRow}
              hideHeader
              height="rows"
              resizableColumns={false}
            />
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
