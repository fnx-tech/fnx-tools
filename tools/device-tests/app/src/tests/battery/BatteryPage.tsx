import { Card, CardContent, Empty, ResponsiveGrid, StatCard, Text } from '@fenix/ui';
import { BatteryCharging, BatteryMedium, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatNumber, formatPercent, NotSupportedPanel, supportOf } from '../../shared';
import { definition } from './definition';
import { hasNoBattery } from './noBattery';
import { batteryWords as w } from './words';

/** The part of the Battery Status API this page reads; TypeScript's DOM types do not include it. */
interface BatteryManager extends EventTarget {
  level: number;
  charging: boolean;
  /** Seconds; Infinity when the browser does not know. */
  chargingTime: number;
  dischargingTime: number;
}

interface BatteryState {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

const EVENTS = ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'];

function readBattery(battery: BatteryManager): BatteryState {
  return {
    level: battery.level,
    charging: battery.charging,
    chargingTime: battery.chargingTime,
    dischargingTime: battery.dischargingTime,
  };
}

/** `'blocked'` when the browser refuses `getBattery` (permissions policy, insecure frame). */
function useBattery(enabled: boolean): BatteryState | 'blocked' | null {
  const [state, setState] = useState<BatteryState | 'blocked' | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const getBattery = (navigator as Navigator & { getBattery: () => Promise<BatteryManager> }).getBattery;
    let battery: BatteryManager | null = null;
    let left = false;
    const update = () => {
      if (battery) setState(readBattery(battery));
    };
    getBattery.call(navigator).then(
      (found) => {
        if (left) return;
        battery = found;
        for (const name of EVENTS) found.addEventListener(name, update);
        update();
      },
      () => {
        if (!left) setState('blocked');
      },
    );
    return () => {
      left = true;
      if (battery) for (const name of EVENTS) battery.removeEventListener(name, update);
    };
  }, [enabled]);
  return state;
}

function toneOf(level: number): 'error' | 'warning' | 'success' {
  if (level < 0.2) return 'error';
  if (level < 0.5) return 'warning';
  return 'success';
}

/** Battery level, charging state and the time left, as the browser reports them. */
export function BatteryPage() {
  const support = supportOf('battery');
  const battery = useBattery(support === 'ok');

  if (support !== 'ok') return <NotSupportedPanel icon={definition.icon} what={w('battery.what')} reason={support} />;
  if (battery === 'blocked') {
    return (
      <Card>
        <CardContent>
          <Empty kind="no-access" look="icon" message={w('battery.blocked')} />
        </CardContent>
      </Card>
    );
  }

  if (!battery) {
    return (
      <Card>
        <CardContent>
          <Text as="p" role="status" tone="muted">
            {w('battery.reading')}
          </Text>
        </CardContent>
      </Card>
    );
  }

  const seconds = battery.charging ? battery.chargingTime : battery.dischargingTime;
  const full = battery.charging && seconds === 0;
  const known = Number.isFinite(seconds) && seconds > 0;
  // Isolates the number so Arabic keeps it left to right.
  const minutes = w('battery.minutes', { minutes: `\u2066${formatNumber(seconds / 60)}\u2069` });
  let time = w('battery.unknown');
  if (full) time = w('battery.full');
  else if (known) time = minutes;

  return (
    <Card>
      <CardContent>
        <ResponsiveGrid itemMinWidth={200}>
          <StatCard icon={BatteryMedium} label={w('battery.level')} value={formatPercent(battery.level)} tone={toneOf(battery.level)} />
          <StatCard
            icon={BatteryCharging}
            label={w('battery.state')}
            value={w(battery.charging ? 'battery.charging' : 'battery.not-charging')}
          />
          <StatCard icon={Clock} label={w(battery.charging ? 'battery.time-to-full' : 'battery.time-to-empty')} value={time} />
        </ResponsiveGrid>
        {hasNoBattery(battery) && (
          <Text as="p" size="sm" tone="muted">
            {w('battery.same-reading')}
          </Text>
        )}
      </CardContent>
    </Card>
  );
}
