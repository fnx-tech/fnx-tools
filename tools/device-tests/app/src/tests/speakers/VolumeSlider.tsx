import { Field, FieldLabel, Slider, Text } from '@fenix/ui';
import { useId } from 'react';
import { formatNumber } from '../../shared';
import { speakersWords } from './words';

export interface VolumeSliderProps {
  /** 0 to 100. */
  percent: number;
  onChange: (percent: number) => void;
}

export function VolumeSlider({ percent, onChange }: VolumeSliderProps) {
  const labelId = useId();
  const value = speakersWords('speakers.volume.value', { percent: formatNumber(percent) });
  return (
    <Field>
      <FieldLabel id={labelId}>{speakersWords('speakers.volume.label')}</FieldLabel>
      <Slider
        min={0}
        max={100}
        step={1}
        value={[percent]}
        onValueChange={([next]) => onChange(next ?? percent)}
        aria-labelledby={labelId}
        aria-valuetext={value}
      />
      <Text as="span">
        <bdi dir="ltr">{value}</bdi>
      </Text>
    </Field>
  );
}
