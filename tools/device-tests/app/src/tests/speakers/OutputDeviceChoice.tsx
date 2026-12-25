import { Button, Combobox, Field, FieldLabel, Text } from '@fenix/ui';
import { useId } from 'react';
import type { MediaDeviceEntry } from '../../shared';
import { speakersWords } from './words';

export interface OutputDeviceChoiceProps {
  /** Whether the browser can send the page's sound to a chosen device. */
  supported: boolean;
  devices: readonly MediaDeviceEntry[];
  chosenId: string | null;
  onChoose: (id: string) => void;
  /** Asks for the microphone once, so the browser names the output devices. */
  onAskNames: () => void;
}

/** A list of output devices, or a note when the browser offers no choice. */
export function OutputDeviceChoice({ supported, devices, chosenId, onChoose, onAskNames }: OutputDeviceChoiceProps) {
  const fieldId = useId();
  if (!supported) {
    return <Text as="p">{speakersWords('speakers.output.unavailable')}</Text>;
  }
  if (chosenId === null) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Text as="p">{speakersWords('speakers.output.names-hidden')}</Text>
        <Button type="button" variant="outline" onClick={onAskNames}>
          {speakersWords('speakers.output.show-names')}
        </Button>
      </div>
    );
  }
  const options = devices.filter((device) => device.id !== '').map((device) => ({ value: device.id, label: device.label }));
  return (
    <Field>
      <FieldLabel htmlFor={fieldId}>{speakersWords('speakers.output.label')}</FieldLabel>
      <Combobox options={options} value={chosenId} onValueChange={onChoose} id={fieldId} searchable={false} />
    </Field>
  );
}
