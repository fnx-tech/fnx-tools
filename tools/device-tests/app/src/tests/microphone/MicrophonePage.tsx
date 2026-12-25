import {
  Alert,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Combobox,
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Separator,
  Stack,
  Switch,
} from '@fenix/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { useLanguage } from '../../app/language/useLanguage';
import { NotSupportedPanel, PermissionRefusedPanel, supportOf, useMediaDevices, usePageCleanup } from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { AppliedSettings } from './AppliedSettings';
import { definition } from './definition';
import { ListeningPanel } from './ListeningPanel';
import { microphoneWords as w } from './words';

// `ended`: the track stopped by itself mid-test (unplugged, taken by another app, permission withdrawn).
type Status = 'idle' | 'starting' | 'running' | 'refused' | 'none' | 'failed' | 'ended';

interface Processing {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

function statusOf(error: unknown): Status {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'refused';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  return 'failed';
}

/** Listens to a microphone: a live wave and its level, a recording played back, and the settings the browser applied. */
export function MicrophonePage() {
  const { language } = useLanguage();
  const media = supportOf('mediaDevices');
  const support = media === 'ok' ? supportOf('audioContext') : media;
  const { devices, chosenId, choose, refresh } = useMediaDevices('audioinput');
  const [status, setStatus] = useState<Status>('idle');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [processing, setProcessing] = useState<Processing>({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
  // `null` asks for the system's microphone; a string is the device the visitor picked or fell back to.
  const askedId = useRef<string | null>(null);
  // Each request gets a number, so a stream that arrives after Stop or a newer request is stopped at once.
  const lastRequest = useRef(0);
  const live = useRef<MediaStream | null>(null);
  // Counts the visitor's own picks, so a request that began before one does not overwrite it.
  const picks = useRef(0);
  const pickerId = useId();
  const echoId = useId();
  const noiseId = useId();
  const gainId = useId();

  const release = () => {
    for (const track of live.current?.getTracks() ?? []) track.stop();
    live.current = null;
    setStream(null);
  };

  const stop = () => {
    lastRequest.current += 1;
    release();
    setStatus('idle');
  };

  const start = (deviceId: string | null, wanted: Processing) => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    const picksAtStart = picks.current;
    release();
    askedId.current = deviceId;
    setStatus('starting');
    navigator.mediaDevices
      .getUserMedia({ audio: { ...(deviceId === null ? {} : { deviceId: { exact: deviceId } }), ...wanted } })
      .then((next) => {
        if (request !== lastRequest.current) {
          for (const track of next.getTracks()) track.stop();
          return;
        }
        live.current = next;
        const audio = next.getAudioTracks()[0];
        audio?.addEventListener('ended', () => {
          if (live.current !== next) return;
          lastRequest.current += 1;
          release();
          setStatus('ended');
        });
        const given = audio?.getSettings().deviceId;
        if (deviceId === null && given && picks.current === picksAtStart) choose(given);
        setStream(next);
        setStatus('running');
        refresh();
      })
      .catch((error: unknown) => {
        if (request === lastRequest.current) setStatus(statusOf(error));
      });
  };

  usePageCleanup(stop);

  // The picked microphone left the list: follow the fallback the device list chose.
  useEffect(() => {
    if (status !== 'running' || askedId.current === null || chosenId === null || chosenId === askedId.current) return;
    start(chosenId, processing);
  });

  if (support !== 'ok') return <NotSupportedPanel icon={definition.icon} what={w('microphone.what-missing')} reason={support} />;

  const running = status === 'running';
  const track = stream?.getAudioTracks()[0];
  const options = devices.filter((device) => device.id !== '').map((device) => ({ value: device.id, label: device.label }));

  // The picker's clear button sends an empty id: that asks for the system's default microphone, never for none.
  const pick = (id: string) => {
    picks.current += 1;
    choose(id);
    if (running) start(id === '' ? null : id, processing);
  };

  const setSwitch = (name: keyof Processing, on: boolean) => {
    const next = { ...processing, [name]: on };
    setProcessing(next);
    if (running) start(askedId.current, next);
  };

  const switches = [
    { name: 'echoCancellation', id: echoId, label: w('microphone.ask.echo') },
    { name: 'noiseSuppression', id: noiseId, label: w('microphone.ask.noise') },
    { name: 'autoGainControl', id: gainId, label: w('microphone.ask.gain') },
  ] as const;

  return (
    <Stack gap="md">
      {status === 'none' && <Alert tone="warning">{w('microphone.none')}</Alert>}
      {status === 'failed' && <Alert tone="error">{w('microphone.failed')}</Alert>}
      {status === 'ended' && <Alert tone="error">{w('microphone.ended')}</Alert>}
      <Card>
        {running && stream !== null ? (
          <ListeningPanel key={stream.id} stream={stream} deviceName={track?.label ?? ''} onStop={stop} />
        ) : (
          <CardContent>
            {status === 'refused' ? (
              <PermissionRefusedPanel what={w('microphone.what')} onRetry={() => start(chosenId, processing)} />
            ) : (
              <TestStartPanel
                icon={definition.icon}
                title={w('microphone.start.title')}
                description={w('microphone.start.body')}
                busy={status === 'starting'}
                onStart={() => start(chosenId, processing)}
                onCancel={stop}
              />
            )}
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{w('microphone.setup.title')}</CardTitle>
          <CardDescription>{w('microphone.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {options.length > 0 && (
              <Field>
                <FieldLabel htmlFor={pickerId}>{w('microphone.device')}</FieldLabel>
                <Combobox
                  id={pickerId}
                  aria-label={w('microphone.device')}
                  searchable={false}
                  locale={language}
                  options={options}
                  value={chosenId ?? ''}
                  onValueChange={pick}
                />
              </Field>
            )}
            <FieldSet>
              <FieldLegend variant="label">{w('microphone.ask.title')}</FieldLegend>
              {switches.map((entry) => (
                <Field key={entry.name} orientation="horizontal">
                  <FieldLabel htmlFor={entry.id}>{entry.label}</FieldLabel>
                  <Switch id={entry.id} checked={processing[entry.name]} onCheckedChange={(on) => setSwitch(entry.name, on)} />
                </Field>
              ))}
            </FieldSet>
          </FieldGroup>
          {track !== undefined && (
            <>
              <Separator />
              <AppliedSettings settings={track.getSettings()} />
            </>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
