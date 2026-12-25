import { Badge, Item, ItemContent, ItemEnd, ItemGroup, ItemTitle, Stack, Text } from '@fenix/ui';
import type { ReactNode } from 'react';
import { formatNumber, NumberPhrase } from '../../shared';
import { microphoneWords as w } from './words';

export interface AppliedSettingsProps {
  settings: MediaTrackSettings;
}

function unknown() {
  return (
    <Text tone="muted" size="sm">
      {w('microphone.settings.unknown')}
    </Text>
  );
}

function onOff(value: boolean | undefined): ReactNode {
  if (value === undefined) return unknown();
  return (
    <Badge tone={value ? 'success' : 'neutral'} size="sm">
      {w(value ? 'microphone.settings.on' : 'microphone.settings.off')}
    </Badge>
  );
}

/** A measured value; its numbers already keep left to right through `NumberPhrase` or `bdi`. */
function reading(value: ReactNode | undefined): ReactNode {
  if (value === undefined) return unknown();
  return (
    <Text as="span" size="sm" weight="medium" numeric>
      {value}
    </Text>
  );
}

/** The settings the browser applied to the microphone track, one row each, so they can be set against the switches above. */
export function AppliedSettings({ settings }: AppliedSettingsProps) {
  const rows = [
    {
      key: 'sample-rate',
      name: w('microphone.settings.sample-rate'),
      value: reading(
        settings.sampleRate === undefined ? undefined : (
          <NumberPhrase words={w} wordKey="microphone.settings.hz" values={{ n: settings.sampleRate }} />
        ),
      ),
    },
    {
      key: 'channels',
      name: w('microphone.settings.channels'),
      value: reading(settings.channelCount === undefined ? undefined : <bdi dir="ltr">{formatNumber(settings.channelCount)}</bdi>),
    },
    { key: 'echo', name: w('microphone.settings.echo'), value: onOff(settings.echoCancellation) },
    { key: 'noise', name: w('microphone.settings.noise'), value: onOff(settings.noiseSuppression) },
    { key: 'gain', name: w('microphone.settings.gain'), value: onOff(settings.autoGainControl) },
  ];
  return (
    <Stack gap="sm">
      <Text weight="medium">{w('microphone.settings.title')}</Text>
      <ItemGroup divided>
        {rows.map((row) => (
          <Item key={row.key} size="sm">
            <ItemContent>
              <ItemTitle>{row.name}</ItemTitle>
            </ItemContent>
            <ItemEnd>{row.value}</ItemEnd>
          </Item>
        ))}
      </ItemGroup>
    </Stack>
  );
}
