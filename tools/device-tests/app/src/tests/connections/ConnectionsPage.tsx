import { Stack } from '@fenix/ui';
import { Bluetooth, Usb } from 'lucide-react';
import { ChooserSection } from './ChooserSection';
import { chooseBluetooth, chooseUsb } from './devices';
import { NfcSection } from './NfcSection';

/** Whether this browser offers Bluetooth, USB and NFC, with a card for each that tries it. */
export function ConnectionsPage() {
  return (
    <Stack gap="md">
      <ChooserSection kind="bluetooth" icon={Bluetooth} choose={chooseBluetooth} />
      <ChooserSection kind="usb" icon={Usb} choose={chooseUsb} />
      <NfcSection />
    </Stack>
  );
}
