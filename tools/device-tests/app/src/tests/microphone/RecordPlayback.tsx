import { Button, Dot, Empty, Row, Stack, Text } from '@fenix/ui';
import { CircleDot, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatNumber, NumberPhrase } from '../../shared';
import { peakOf } from '../../shared/loudness';
import { TakeWave } from './TakeWave';
import { microphoneWords as w } from './words';

export interface RecordPlaybackProps {
  stream: MediaStream;
  /** Reads the sound while recording, to draw the recording's wave; without it the wave is left out. */
  analyser: AnalyserNode | null;
}

/** A recording stops by itself after this long, so the sound kept in memory stays small. */
const RECORD_LIMIT_MS = 60_000;
/** How often the recording's wave takes a reading and the time shown moves on. */
const READ_EVERY_MS = 50;

interface Take {
  peaks: number[];
  ms: number;
}

interface Session {
  recorder: MediaRecorder | null;
  limit: number;
  reader: number;
  player: HTMLAudioElement | null;
  url: string;
}

const NO_SESSION: Session = { recorder: null, limit: 0, reader: 0, player: null, url: '' };

/** Stops the recording and the playback of `session` and frees its sound. */
function drop(session: Session) {
  window.clearTimeout(session.limit);
  window.clearInterval(session.reader);
  if (session.recorder?.state === 'recording') {
    session.recorder.ondataavailable = null;
    session.recorder.onstop = null;
    session.recorder.stop();
  }
  session.player?.pause();
  if (session.url !== '') URL.revokeObjectURL(session.url);
}

/** A time of up to an hour as minutes and seconds, such as "0:07", always in Western digits. */
function clockOf(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${formatNumber(Math.floor(seconds / 60))}:${formatNumber(seconds % 60).padStart(2, '0')}`;
}

/**
 * Records `stream` into memory between Record and Stop recording, for at most a minute, then plays it back and draws its wave;
 * nothing is saved, and all of it is dropped when it goes.
 */
export function RecordPlayback({ stream, analyser }: RecordPlaybackProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  // The browser refused to start a recorder; the previous take, if any, stays.
  const [startFailed, setStartFailed] = useState(false);
  // The browser refused to play the finished clip on its own, so only a press on Play can.
  const [playBlocked, setPlayBlocked] = useState(false);
  const session = useRef<Session>({ ...NO_SESSION });

  const play = () => {
    const current = session.current;
    if (current.url === '') return;
    current.player?.pause();
    current.player = new Audio(current.url);
    setPlayBlocked(false);
    current.player.play().catch(() => setPlayBlocked(true));
  };

  useEffect(() => {
    const holder = session;
    return () => drop(holder.current);
  }, []);

  if (typeof MediaRecorder === 'undefined') {
    return <Empty look="line" kind="no-data" title={w('microphone.record.unsupported')} />;
  }

  const record = () => {
    const chunks: Blob[] = [];
    const peaks: number[] = [];
    const samples = analyser === null ? null : new Float32Array(analyser.fftSize);
    const startedAt = Date.now();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
      recorder.start();
    } catch {
      setStartFailed(true);
      return;
    }
    drop(session.current);
    session.current = { ...NO_SESSION, recorder };
    setTake(null);
    setStartFailed(false);
    setPlayBlocked(false);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      const current = session.current;
      window.clearTimeout(current.limit);
      window.clearInterval(current.reader);
      current.recorder = null;
      current.url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      setRecording(false);
      setTake({ peaks, ms: Math.min(RECORD_LIMIT_MS, Date.now() - startedAt) });
      play();
    };
    session.current.reader = window.setInterval(() => {
      if (analyser !== null && samples !== null) {
        analyser.getFloatTimeDomainData(samples);
        peaks.push(peakOf(samples));
      }
      setElapsed(Math.floor((Date.now() - startedAt) / 1000) * 1000);
    }, READ_EVERY_MS);
    session.current.limit = window.setTimeout(() => recorder.stop(), RECORD_LIMIT_MS);
    setElapsed(0);
    setRecording(true);
  };

  const stopRecording = () => {
    if (session.current.recorder?.state === 'recording') session.current.recorder.stop();
  };

  return (
    <Stack gap="md">
      <Text weight="medium">{w('microphone.record.title')}</Text>
      {startFailed && <Empty look="line" kind="no-data" title={w('microphone.record.unsupported')} />}
      {take !== null && !recording && <TakeWave peaks={take.peaks} label={w('microphone.record.wave')} />}
      <Row gap="md">
        {recording ? (
          <>
            <Button type="button" icon={Square} onClick={stopRecording}>
              {w('microphone.record.stop')}
            </Button>
            <Row gap="sm">
              <Dot tone="error" />
              <Text tone="muted" size="sm">
                {w('microphone.record.recording')}
              </Text>
              <bdi dir="ltr">
                <Text as="span" size="xl" weight="semibold" numeric>
                  {clockOf(elapsed)}
                </Text>
              </bdi>
            </Row>
          </>
        ) : take === null ? (
          <Button type="button" icon={CircleDot} onClick={record}>
            {w('microphone.record.begin')}
          </Button>
        ) : (
          <>
            <Button type="button" icon={Play} onClick={play}>
              {w('microphone.record.play')}
            </Button>
            <Button type="button" variant="outline" icon={CircleDot} onClick={record}>
              {w('microphone.record.again')}
            </Button>
            <bdi dir="ltr">
              <Text as="span" tone="muted" numeric>
                {clockOf(take.ms)}
              </Text>
            </bdi>
          </>
        )}
      </Row>
      {playBlocked && (
        <Text as="span" role="status" tone="muted" size="sm">
          {w('microphone.record.press-play')}
        </Text>
      )}
      <Text tone="muted" size="sm">
        <NumberPhrase words={w} wordKey="microphone.record.limit" values={{ n: RECORD_LIMIT_MS / 1000 }} /> {w('microphone.record.note')}
      </Text>
    </Stack>
  );
}
