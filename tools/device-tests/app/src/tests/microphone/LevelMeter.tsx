import { Badge, Progress, Row, Stack, Text } from '@fenix/ui';
import { useEffect, useState } from 'react';
import { formatPercent } from '../../shared';
import { CLIP_LEVEL, peakOf } from '../../shared/loudness';
import { microphoneWords as w } from './words';

export interface LevelMeterProps {
  analyser: AnalyserNode;
}

const PEAK_HOLD_MS = 1000;
const SILENT_AFTER_MS = 3000;
/** The clipping warning stays this long after the last clipped moment, so a loud word does not make it flicker. */
const CLIP_HOLD_MS = 1500;

/** The live sound level, the loudest moment held for a second, and a warning while the sound clips or nothing is heard. */
export function LevelMeter({ analyser }: LevelMeterProps) {
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [silent, setSilent] = useState(false);
  const [clipping, setClipping] = useState(false);

  useEffect(() => {
    const samples = new Float32Array(analyser.fftSize);
    let held = 0;
    let heldAt = 0;
    // The first frame's time, then the last frame with any sound.
    let heardAt: number | null = null;
    let clippedAt = Number.NEGATIVE_INFINITY;
    let frame = requestAnimationFrame(function measure(now) {
      analyser.getFloatTimeDomainData(samples);
      const loudest = peakOf(samples);
      const value = Math.round(loudest * 100);
      if (value >= held || now - heldAt > PEAK_HOLD_MS) {
        held = value;
        heldAt = now;
      }
      if (value > 0 || heardAt === null) heardAt = now;
      if (loudest >= CLIP_LEVEL) clippedAt = now;
      setSilent(now - heardAt > SILENT_AFTER_MS);
      setClipping(now - clippedAt <= CLIP_HOLD_MS);
      setLevel(value);
      setPeak(held);
      frame = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(frame);
      setSilent(false);
      setClipping(false);
    };
  }, [analyser]);

  const message = clipping ? w('microphone.clipping.advice') : silent ? w('microphone.silent') : '';

  return (
    <Stack gap="sm">
      <Row gap="sm">
        <Text weight="medium">{w('microphone.level')}</Text>
        <Row gap="sm" className="ms-auto">
          {clipping && (
            <Badge tone="error" size="sm">
              {w('microphone.clipping')}
            </Badge>
          )}
          <Text tone="muted" size="sm">
            {w('microphone.peak')}{' '}
            <bdi dir="ltr">
              <Text as="span" size="sm" numeric weight="medium" tone="default">
                {formatPercent(peak / 100)}
              </Text>
            </bdi>
          </Text>
        </Row>
      </Row>
      <Progress size="lg" value={level} tone={clipping ? 'error' : 'default'} aria-label={w('microphone.level')} />
      <Text role="status" size="sm" tone={clipping ? 'status-error' : 'muted'}>
        {message}
      </Text>
    </Stack>
  );
}
