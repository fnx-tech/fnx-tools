import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dot, FieldGroup, Row, Separator, Stack, Text } from '@fenix/ui';
import { useEffect, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { NotSupportedPanel, NumberPhrase, PermissionRefusedPanel, supportOf, useMediaDevices } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { ChannelButtons } from './ChannelButtons';
import { definition } from './definition';
import { OutputDeviceChoice } from './OutputDeviceChoice';
import { SilentModeNote } from './SilentModeNote';
import { type Channel, canChooseOutput } from './tonePlayer';
import { useTonePlayer } from './useTonePlayer';
import { VolumeSlider } from './VolumeSlider';
import { speakersWords } from './words';

const START_VOLUME_PERCENT = 30;

type Sound = Channel | 'sweep';

export function SpeakersPage() {
  const support = supportOf('audioContext');
  if (support !== 'ok') {
    return <NotSupportedPanel icon={definition.icon} what={speakersWords('speakers.missing')} reason={support} />;
  }
  return <SpeakersTest />;
}

function SpeakersTest() {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState<Sound | null>(null);
  const [hz, setHz] = useState<number | null>(null);
  const [volume, setVolume] = useState(START_VOLUME_PERCENT);
  const [namesRefused, setNamesRefused] = useState(false);
  const ended = () => {
    setPlaying(null);
    setHz(null);
  };
  const player = useTonePlayer(ended);
  const outputs = useMediaDevices('audiooutput');

  useEffect(() => {
    player.setOutput(outputs.chosenId);
  }, [player, outputs.chosenId]);

  // Chrome names output devices only after a permission; the microphone stream is stopped at once.
  const askNames = () => {
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((stream) => {
        for (const track of stream.getTracks()) track.stop();
        setNamesRefused(false);
        outputs.refresh();
      })
      .catch(() => setNamesRefused(true));
  };

  const stop = () => {
    player.stop();
    setPlaying(null);
    setHz(null);
  };
  const finish = () => {
    stop();
    setStarted(false);
  };
  const play = (channel: Channel) => {
    setHz(null);
    player.setVolume(volume / 100);
    player.tone(channel);
    setPlaying(channel);
  };
  const sweep = () => {
    player.setVolume(volume / 100);
    player.sweep(setHz, ended);
    setPlaying('sweep');
  };
  const changeVolume = (percent: number) => {
    setVolume(percent);
    player.setVolume(percent / 100);
  };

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
                  {speakersWords('speakers.ready')}
                </Row>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChannelButtons playing={playing === 'sweep' ? null : playing} offerFirst={playing === null} onPlay={play} onStop={stop} />
              <Separator />
              <Stack gap="sm">
                <Text weight="medium">{speakersWords('speakers.sweep.title')}</Text>
                <Text size="sm" tone="muted">
                  {speakersWords('speakers.sweep.help')}
                </Text>
                <Row gap="md">
                  <Button type="button" variant={playing === 'sweep' ? 'default' : 'outline'} onClick={playing === 'sweep' ? stop : sweep}>
                    {speakersWords(playing === 'sweep' ? 'speakers.sweep.stop' : 'speakers.sweep.play')}
                  </Button>
                  {hz !== null && (
                    <Text as="span" aria-live="polite">
                      <NumberPhrase words={speakersWords} wordKey="speakers.sweep.frequency" values={{ hz }} />
                    </Text>
                  )}
                </Row>
              </Stack>
            </CardContent>
          </>
        ) : (
          <CardContent>
            <TestStartPanel
              icon={definition.icon}
              title={speakersWords('speakers.start.title')}
              description={speakersWords('speakers.start.body')}
              onStart={() => setStarted(true)}
            />
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{speakersWords('speakers.setup.title')}</CardTitle>
          <CardDescription>{speakersWords('speakers.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <VolumeSlider percent={volume} onChange={changeVolume} />
            <OutputDeviceChoice
              supported={canChooseOutput()}
              devices={outputs.devices}
              chosenId={outputs.chosenId}
              onChoose={outputs.choose}
              onAskNames={askNames}
            />
          </FieldGroup>
          {namesRefused && <PermissionRefusedPanel what={speakersWords('speakers.output.what')} onRetry={askNames} />}
        </CardContent>
      </Card>
    </Stack>
  );
}
