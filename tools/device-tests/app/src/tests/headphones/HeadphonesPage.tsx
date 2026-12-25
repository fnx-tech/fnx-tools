import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dot,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Row,
  Separator,
  Slider,
  Stack,
  Text,
} from '@fenix/ui';
import { useId, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { formatNumber, NotSupportedPanel, NumberPhrase, supportOf } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { ChannelButtons } from '../speakers/ChannelButtons';
import { SilentModeNote } from '../speakers/SilentModeNote';
import type { Channel } from '../speakers/tonePlayer';
import { useTonePlayer } from '../speakers/useTonePlayer';
import { VolumeSlider } from '../speakers/VolumeSlider';
import { definition } from './definition';
import { headphonesWords } from './words';

const START_VOLUME_PERCENT = 30;

type Sound = Channel | 'in-phase' | 'inverted';
const PHASE_STEPS = [
  { sound: 'in-phase', key: 'headphones.phase.in' },
  { sound: 'inverted', key: 'headphones.phase.inverted' },
] as const;

export function HeadphonesPage() {
  const support = supportOf('audioContext');
  if (support !== 'ok') {
    return <NotSupportedPanel icon={definition.icon} what={headphonesWords('headphones.missing')} reason={support} />;
  }
  return <HeadphonesTest />;
}

function HeadphonesTest() {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState<Sound | null>(null);
  const [volume, setVolume] = useState(START_VOLUME_PERCENT);
  // -100 is left only, 100 right only.
  const [balance, setBalance] = useState(0);
  const player = useTonePlayer(() => setPlaying(null));
  const balanceId = useId();

  const stop = () => {
    player.stop();
    setPlaying(null);
  };
  const finish = () => {
    stop();
    setStarted(false);
  };
  const begin = () => {
    player.setVolume(volume / 100);
    player.setBalance(balance / 100);
  };
  const play = (channel: Channel) => {
    begin();
    player.tone(channel);
    setPlaying(channel);
  };
  const playPhase = (sound: 'in-phase' | 'inverted') => {
    begin();
    player.phase(sound === 'inverted');
    setPlaying(sound);
  };
  const changeVolume = (percent: number) => {
    setVolume(percent);
    player.setVolume(percent / 100);
  };
  const changeBalance = (next: number) => {
    setBalance(next);
    player.setBalance(next / 100);
  };

  const left = Math.min(100, 100 - balance);
  const right = Math.min(100, 100 + balance);
  const balanceText = headphonesWords('headphones.balance.value', { left: formatNumber(left), right: formatNumber(right) });
  const channelPlaying = playing === 'in-phase' || playing === 'inverted' ? null : playing;

  return (
    <Stack gap="md">
      <SilentModeNote />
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
                  {headphonesWords('headphones.ready')}
                </Row>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChannelButtons playing={channelPlaying} offerFirst={playing === null} onPlay={play} onStop={stop} />
              <Separator />
              <Stack gap="sm">
                <Text weight="medium">{headphonesWords('headphones.phase.title')}</Text>
                <Text size="sm" tone="muted">
                  {headphonesWords('headphones.phase.help')}
                </Text>
                <Row gap="sm" className="flex-wrap">
                  {PHASE_STEPS.map(({ sound, key }) => (
                    <Button
                      key={sound}
                      type="button"
                      variant={playing === sound ? 'default' : 'outline'}
                      aria-pressed={playing === sound}
                      onClick={() => (playing === sound ? stop() : playPhase(sound))}
                    >
                      {headphonesWords(key)}
                    </Button>
                  ))}
                </Row>
              </Stack>
            </CardContent>
          </>
        ) : (
          <CardContent>
            <TestStartPanel
              icon={definition.icon}
              title={headphonesWords('headphones.start.title')}
              description={headphonesWords('headphones.start.body')}
              onStart={() => setStarted(true)}
            />
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{headphonesWords('headphones.setup.title')}</CardTitle>
          <CardDescription>{headphonesWords('headphones.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <VolumeSlider percent={volume} onChange={changeVolume} />
            <Field>
              <FieldLabel id={balanceId}>{headphonesWords('headphones.balance.label')}</FieldLabel>
              <FieldDescription>{headphonesWords('headphones.balance.help')}</FieldDescription>
              <div dir="ltr">
                <Slider
                  min={-100}
                  max={100}
                  step={1}
                  value={[balance]}
                  onValueChange={([next]) => changeBalance(next ?? balance)}
                  aria-labelledby={balanceId}
                  aria-valuetext={balanceText}
                />
              </div>
              <Text as="span">
                <NumberPhrase words={headphonesWords} wordKey="headphones.balance.value" values={{ left, right }} />
              </Text>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
    </Stack>
  );
}
