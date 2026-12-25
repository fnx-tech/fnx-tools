import { Button, CardContent, CardDescription, CardHeader, CardTitle, Dot, Row, Separator } from '@fenix/ui';
import { appWords } from '../../app/language/appWords';
import { SoundWave } from '../../shared/SoundWave';
import { LevelMeter } from './LevelMeter';
import { RecordPlayback } from './RecordPlayback';
import { useSoundAnalyser } from './useSoundAnalyser';
import { microphoneWords as w } from './words';

export interface ListeningPanelProps {
  stream: MediaStream;
  /** The microphone's name as the browser gives it; empty when it gives none. */
  deviceName: string;
  onStop: () => void;
}

/** The inside of the microphone card while it listens: the live wave, the level and the recorder, with Stop in its header. */
export function ListeningPanel({ stream, deviceName, onStop }: ListeningPanelProps) {
  const analyser = useSoundAnalyser(stream);
  return (
    <>
      <CardHeader
        actions={
          <Button type="button" variant="outline" onClick={onStop}>
            {appWords('shared.stop')}
          </Button>
        }
      >
        <CardTitle>
          <Row gap="sm">
            <Dot tone="success" />
            {w('microphone.listening')}
          </Row>
        </CardTitle>
        {deviceName !== '' && <CardDescription>{deviceName}</CardDescription>}
      </CardHeader>
      <CardContent>
        <SoundWave analyser={analyser} label={w('microphone.wave')} />
        {analyser !== null && <LevelMeter analyser={analyser} />}
        <Separator />
        <RecordPlayback stream={stream} analyser={analyser} />
      </CardContent>
    </>
  );
}
