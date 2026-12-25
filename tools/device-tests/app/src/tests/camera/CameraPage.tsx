import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Combobox,
  Dot,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Item,
  ItemContent,
  ItemEnd,
  ItemGroup,
  ItemTitle,
  Row,
  Separator,
  Slider,
  Stack,
  Switch,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { Camera } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { useLanguage } from '../../app/language/useLanguage';
import {
  formatNumber,
  NotSupportedPanel,
  NumberPhrase,
  PermissionRefusedPanel,
  supportOf,
  useMediaDevices,
  usePageCleanup,
} from '../../shared';
import { TestStartPanel } from '../../shared/TestStartPanel';
import { CameraPhoto } from './CameraPhoto';
import {
  type CameraFailure,
  type CameraRequest,
  constraintsOf,
  type Facing,
  failureOf,
  RESOLUTIONS,
  type Resolution,
} from './cameraRequest';
import { definition } from './definition';
import { useDrawnSize } from './useDrawnSize';
import { useMeasuredFrameRate } from './useMeasuredFrameRate';
import { cameraWords as w } from './words';

interface Running {
  stream: MediaStream;
  settings: MediaTrackSettings;
  /** Empty where the browser has no `getCapabilities` (Firefox). */
  capabilities: CameraCapabilities;
}

// `torch` and `zoom` are not in the TypeScript lib's capability types.
type CameraCapabilities = MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number; step?: number } };
type CameraSettings = MediaTrackSettings & { zoom?: number };

// `ended`: the track stopped by itself mid-test (unplugged, taken by another app, permission withdrawn).
type Shown = CameraFailure | 'ended';

const FAILURE_KEYS: Record<Exclude<Shown, 'refused'>, string> = {
  none: 'camera.none',
  busy: 'camera.busy',
  failed: 'camera.failed',
  ended: 'camera.ended',
};

const RESOLUTION_KEYS: Record<Resolution, string> = {
  default: 'camera.resolution.default',
  '720p': 'camera.resolution.720p',
  '1080p': 'camera.resolution.1080p',
  highest: 'camera.resolution.highest',
};

function stopStream(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

/** Shows the live camera with what it gives, takes a still, and lets the visitor pick the camera and its size. */
export function CameraPage() {
  const { language } = useLanguage();
  const support = supportOf('mediaDevices');
  const { devices, chosenId, choose, refresh } = useMediaDevices('videoinput');
  const [running, setRunning] = useState<Running | null>(null);
  const [starting, setStarting] = useState(false);
  const [failure, setFailure] = useState<Shown | null>(null);
  const [resolution, setResolution] = useState<Resolution>('default');
  const [facing, setFacing] = useState<Facing | null>(null);
  const [mirrorChoice, setMirrorChoice] = useState<boolean | null>(null);
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [refused, setRefused] = useState<'torch' | 'zoom' | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  // The stream on screen or on its way; a newer request or a stop invalidates an older one still waiting.
  const live = useRef<MediaStream | null>(null);
  const asked = useRef(0);
  const deviceFieldId = useId();
  const mirrorId = useId();
  const torchId = useId();
  const zoomLabelId = useId();
  const measured = useMeasuredFrameRate(video, running?.stream ?? null);
  const drawn = useDrawnSize(video, running?.stream ?? null);

  const stop = () => {
    asked.current += 1;
    stopStream(live.current);
    live.current = null;
    if (video.current) video.current.srcObject = null;
    setRunning(null);
    setStarting(false);
    setTorch(false);
    setZoom(null);
    setRefused(null);
    setPhoto(null);
  };
  usePageCleanup(stop);

  const start = (request: CameraRequest) => {
    asked.current += 1;
    const ticket = asked.current;
    stopStream(live.current);
    live.current = null;
    setFailure(null);
    setStarting(true);
    setTorch(false);
    setZoom(null);
    setRefused(null);
    navigator.mediaDevices.getUserMedia(constraintsOf(request)).then(
      (stream) => {
        if (ticket !== asked.current) {
          stopStream(stream);
          return;
        }
        live.current = stream;
        const track = stream.getVideoTracks()[0];
        track?.addEventListener('ended', () => {
          if (live.current !== stream) return;
          stop();
          setFailure('ended');
        });
        const settings = track?.getSettings() ?? {};
        if (video.current) video.current.srcObject = stream;
        const capabilities: CameraCapabilities = typeof track?.getCapabilities === 'function' ? track.getCapabilities() : {};
        setRunning({ stream, settings, capabilities });
        setStarting(false);
        if (settings.deviceId) choose(settings.deviceId);
        refresh();
      },
      (error: unknown) => {
        if (ticket !== asked.current) return;
        setRunning(null);
        setStarting(false);
        setFailure(failureOf(error));
      },
    );
  };

  const requestWith = (change: Partial<CameraRequest>): CameraRequest => ({ deviceId: chosenId, facing, resolution, ...change });

  // The stream whose camera has appeared in the device list; only such a camera can be unplugged. A list without ids
  // (before permission) or a track id the browser never lists would otherwise restart the camera, or loop.
  const listed = useRef<MediaStream | null>(null);
  useEffect(() => {
    if (running === null || starting) return;
    const activeId = running.settings.deviceId;
    if (!activeId) return;
    if (devices.some((device) => device.id === activeId)) listed.current = running.stream;
    else if (listed.current === running.stream) {
      listed.current = null;
      start(requestWith({ facing: null }));
    }
  });

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );

  if (support !== 'ok') return <NotSupportedPanel icon={definition.icon} what={w('camera.what-missing')} reason={support} />;

  // The picker's clear button sends an empty id: that asks for the system's default camera, never for no camera.
  const pickDevice = (id: string) => {
    choose(id);
    setFacing(null);
    if (running || starting) start({ deviceId: id === '' ? null : id, facing: null, resolution });
  };
  const pickFacing = (next: string) => {
    if (next !== 'user' && next !== 'environment') return;
    setFacing(next);
    setMirrorChoice(null);
    if (running || starting) start(requestWith({ facing: next }));
  };
  const pickResolution = (next: string) => {
    const found = RESOLUTIONS.find((item) => item === next);
    if (found === undefined) return;
    setResolution(found);
    if (running || starting) start(requestWith({ resolution: found }));
  };

  const applyToTrack = (constraint: Record<string, unknown>, onRefused: () => void) => {
    const stream = live.current;
    const track = stream?.getVideoTracks()[0];
    // A refusal for a stream that has since been replaced says nothing about the new one.
    track?.applyConstraints({ advanced: [constraint] }).catch(() => {
      if (live.current === stream) onRefused();
    });
  };
  const changeTorch = (next: boolean) => {
    setTorch(next);
    setRefused(null);
    applyToTrack({ torch: next }, () => {
      setTorch(!next);
      setRefused('torch');
    });
  };
  const changeZoom = (next: number) => {
    const previous = zoomNow;
    setZoom(next);
    setRefused(null);
    applyToTrack({ zoom: next }, () => {
      setZoom(previous);
      setRefused('zoom');
    });
  };

  const takePhoto = () => {
    const element = video.current;
    if (!element || element.videoWidth === 0) return;
    const ticket = asked.current;
    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d')?.drawImage(element, 0, 0);
    canvas.toBlob((blob) => {
      if (blob && ticket === asked.current) setPhoto(URL.createObjectURL(blob));
    }, 'image/png');
  };

  const settings: CameraSettings | undefined = running?.settings;
  const capabilities = running?.capabilities;
  const zoomRange = capabilities?.zoom && capabilities.zoom.max > capabilities.zoom.min ? capabilities.zoom : null;
  const zoomNow = zoom ?? settings?.zoom ?? zoomRange?.min ?? 1;
  const hasTorch = capabilities?.torch === true;
  const size =
    drawn ?? (settings?.width !== undefined && settings.height !== undefined ? { width: settings.width, height: settings.height } : null);
  const maxWidth = capabilities?.width?.max;
  const maxHeight = capabilities?.height?.max;
  const maxRate = capabilities?.frameRate?.max;
  const facingNow = settings?.facingMode === 'user' || settings?.facingMode === 'environment' ? settings.facingMode : null;
  // A webcam reports no facing and faces the visitor, so it mirrors like a front camera.
  const mirrored = mirrorChoice ?? facingNow !== 'environment';
  const choosable = devices.filter((device) => device.id !== '');

  const deviceName = running?.stream.getVideoTracks()[0]?.label ?? '';
  const facts: { key: string; name: string; value: ReactNode }[] = [
    {
      key: 'given-size',
      name: w('camera.given-size'),
      value: size !== null ? <bdi dir="ltr">{w('camera.size', { width: size.width, height: size.height })}</bdi> : undefined,
    },
    {
      key: 'given-rate',
      name: w('camera.given-rate'),
      value:
        settings?.frameRate !== undefined ? (
          <NumberPhrase words={w} wordKey="camera.rate" values={{ fps: settings.frameRate }} />
        ) : undefined,
    },
    ...(maxWidth !== undefined && maxHeight !== undefined
      ? [
          {
            key: 'max-size',
            name: w('camera.max-size'),
            value: <bdi dir="ltr">{w('camera.size', { width: maxWidth, height: maxHeight })}</bdi>,
          },
        ]
      : []),
    ...(maxRate !== undefined
      ? [
          {
            key: 'max-rate',
            name: w('camera.max-rate'),
            value: <NumberPhrase words={w} wordKey="camera.rate" values={{ fps: Math.round(maxRate) }} />,
          },
        ]
      : []),
  ];

  return (
    <Stack gap="md">
      {failure !== null && failure !== 'refused' && (
        <Alert tone="error">
          <AlertDescription>{w(FAILURE_KEYS[failure])}</AlertDescription>
        </Alert>
      )}
      <Card>
        {running && (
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
                {w('camera.live')}
              </Row>
            </CardTitle>
            {deviceName !== '' && <CardDescription>{deviceName}</CardDescription>}
          </CardHeader>
        )}
        <CardContent>
          {running === null &&
            (failure === 'refused' ? (
              <PermissionRefusedPanel what={w('camera.what')} onRetry={() => start(requestWith({}))} />
            ) : (
              <TestStartPanel
                icon={definition.icon}
                title={w('camera.start.title')}
                description={w('camera.start.body')}
                busy={starting}
                onStart={() => start(requestWith({}))}
                onCancel={stop}
              />
            ))}
          {/* Stays mounted while hidden: `start` hands the stream to this element through the ref. */}
          <video
            ref={video}
            autoPlay
            playsInline
            muted
            hidden={running === null}
            aria-label={w('camera.preview')}
            className={mirrored ? 'w-full -scale-x-100' : 'w-full'}
          />
          {running && (
            <>
              <Row gap="sm">
                <Text weight="medium">{w('camera.measured-rate')}</Text>
                <Row className="ms-auto">
                  <Text as="span" size="sm" weight="medium" numeric>
                    {measured !== null ? (
                      <NumberPhrase words={w} wordKey="camera.rate" values={{ fps: measured }} />
                    ) : (
                      w('camera.measuring')
                    )}
                  </Text>
                </Row>
              </Row>
              <Separator />
              <Row gap="sm">
                <Button type="button" icon={Camera} onClick={takePhoto}>
                  {w('camera.photo.take')}
                </Button>
                <Text as="span" role="status" tone="muted" size="sm">
                  {photo ? w('camera.photo.taken') : ''}
                </Text>
              </Row>
              {photo && <CameraPhoto url={photo} />}
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{w('camera.setup.title')}</CardTitle>
          <CardDescription>{w('camera.setup.note')}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {choosable.length > 0 && (
              <Field>
                <FieldLabel htmlFor={deviceFieldId}>{w('camera.device')}</FieldLabel>
                <Combobox
                  id={deviceFieldId}
                  aria-label={w('camera.device')}
                  searchable={false}
                  locale={language}
                  options={choosable.map((device) => ({ value: device.id, label: device.label }))}
                  value={chosenId ?? ''}
                  onValueChange={(id) => pickDevice(id)}
                />
              </Field>
            )}
            <FieldSet>
              <FieldLegend variant="label">{w('camera.resolution')}</FieldLegend>
              <ToggleGroup
                type="single"
                variant="outline"
                aria-label={w('camera.resolution')}
                value={resolution}
                onValueChange={pickResolution}
                className="flex-wrap justify-start"
              >
                {RESOLUTIONS.map((item) => (
                  <ToggleGroupItem key={item} value={item}>
                    {w(RESOLUTION_KEYS[item])}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
            {facingNow !== null && (
              <FieldSet>
                <FieldLegend variant="label">{w('camera.facing')}</FieldLegend>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  aria-label={w('camera.facing')}
                  value={facing ?? facingNow}
                  onValueChange={pickFacing}
                  className="justify-start"
                >
                  <ToggleGroupItem value="user">{w('camera.facing.front')}</ToggleGroupItem>
                  <ToggleGroupItem value="environment">{w('camera.facing.back')}</ToggleGroupItem>
                </ToggleGroup>
              </FieldSet>
            )}
            <Field orientation="horizontal">
              <FieldLabel htmlFor={mirrorId}>{w('camera.mirror')}</FieldLabel>
              <Switch id={mirrorId} checked={mirrored} onCheckedChange={setMirrorChoice} />
            </Field>
            {running && (hasTorch || zoomRange !== null) && (
              <FieldSet>
                <FieldLegend variant="label">{w('camera.controls')}</FieldLegend>
                {hasTorch && (
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor={torchId}>{w('camera.torch')}</FieldLabel>
                    <Switch id={torchId} checked={torch} onCheckedChange={changeTorch} />
                    {refused === 'torch' && <FieldError>{w('camera.refused')}</FieldError>}
                  </Field>
                )}
                {zoomRange !== null && (
                  <Field>
                    <FieldLabel id={zoomLabelId}>{w('camera.zoom')}</FieldLabel>
                    <Slider
                      min={zoomRange.min}
                      max={zoomRange.max}
                      step={zoomRange.step ?? 0.1}
                      value={[zoomNow]}
                      onValueChange={([next]) => changeZoom(next ?? zoomNow)}
                      aria-labelledby={zoomLabelId}
                      aria-valuetext={w('camera.zoom.value', { zoom: formatNumber(zoomNow, { maxDecimals: 1 }) })}
                    />
                    <Text as="span">
                      <bdi dir="ltr">{w('camera.zoom.value', { zoom: formatNumber(zoomNow, { maxDecimals: 1 }) })}</bdi>
                    </Text>
                    {refused === 'zoom' && <FieldError>{w('camera.refused')}</FieldError>}
                  </Field>
                )}
              </FieldSet>
            )}
          </FieldGroup>
          {settings && (
            <>
              <Separator />
              <Stack gap="sm">
                <Text weight="medium">{w('camera.facts.title')}</Text>
                <ItemGroup divided>
                  {facts.map((fact) => (
                    <Item key={fact.key} size="sm">
                      <ItemContent>
                        <ItemTitle>{fact.name}</ItemTitle>
                      </ItemContent>
                      <ItemEnd>
                        {fact.value === undefined ? (
                          <Text tone="muted" size="sm">
                            {w('camera.unknown')}
                          </Text>
                        ) : (
                          <Text as="span" size="sm" weight="medium" numeric>
                            {fact.value}
                          </Text>
                        )}
                      </ItemEnd>
                    </Item>
                  ))}
                </ItemGroup>
              </Stack>
            </>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
