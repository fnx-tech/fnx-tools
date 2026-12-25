import { Text } from '@fenix/ui';
import { deviceCheckWords as w } from './words';

export interface DeviceLineProps {
  browser: string;
  system: string;
}

/** The device line with the browser and system names in `ltr` spans, so Arabic keeps their version digits in order. */
export function DeviceLine({ browser, system }: DeviceLineProps) {
  const browserMark = '\u0000';
  const systemMark = '\u0001';
  const [before = '', rest = ''] = w('device-check.device', { browser: browserMark, system: systemMark }).split(browserMark);
  const [middle = '', after = ''] = rest.split(systemMark);
  return (
    <Text as="p">
      {before}
      <span dir="ltr">{browser}</span>
      {middle}
      <span dir="ltr">{system}</span>
      {after}
    </Text>
  );
}
