/** One fact about a chosen device, as the browser gives it; `null` when it gives none. */
export interface DeviceFact {
  labelKey: string;
  value: string | null;
  /** Names and ids keep left-to-right order inside an Arabic page. */
  ltr: boolean;
}

/** The part of Web Bluetooth this page uses; TypeScript's DOM types do not include it. */
interface BluetoothApi {
  /** Missing in some browsers; false when the computer has no Bluetooth adapter or it is off. */
  getAvailability?: () => Promise<boolean>;
  requestDevice: (options: { acceptAllDevices: true }) => Promise<{ name?: string; id: string }>;
}

/** The part of WebUSB this page uses. */
interface UsbApi {
  requestDevice: (options: { filters: never[] }) => Promise<{
    productName?: string;
    manufacturerName?: string;
    vendorId: number;
    productId: number;
    serialNumber?: string;
  }>;
}

const hex = (value: number) => `0x${value.toString(16).padStart(4, '0')}`;

/** Opens the browser's own Bluetooth chooser; connects to nothing. Must run straight from a click. */
export async function chooseBluetooth(): Promise<DeviceFact[]> {
  const { bluetooth } = navigator as Navigator & { bluetooth: BluetoothApi };
  // Chrome rejects the chooser with the same NotFoundError for "no adapter" as for "closed", so ask first.
  if ((await bluetooth.getAvailability?.()) === false) throw new DOMException('No Bluetooth adapter.', 'NotSupportedError');
  const device = await bluetooth.requestDevice({ acceptAllDevices: true });
  return [
    { labelKey: 'connections.name', value: device.name || null, ltr: true },
    { labelKey: 'connections.id', value: device.id, ltr: true },
  ];
}

/** Opens the browser's own USB chooser; opens no device. Must run straight from a click. */
export async function chooseUsb(): Promise<DeviceFact[]> {
  const { usb } = navigator as Navigator & { usb: UsbApi };
  const device = await usb.requestDevice({ filters: [] });
  return [
    { labelKey: 'connections.product', value: device.productName || null, ltr: true },
    { labelKey: 'connections.manufacturer', value: device.manufacturerName || null, ltr: true },
    { labelKey: 'connections.vendor-id', value: hex(device.vendorId), ltr: true },
    { labelKey: 'connections.product-id', value: hex(device.productId), ltr: true },
    { labelKey: 'connections.serial', value: device.serialNumber || null, ltr: true },
  ];
}

/**
 * A chooser the visitor closed without picking: not a failure.
 * Chrome's Bluetooth also rejects with NotFoundError when the computer has no adapter, so there only its "User cancelled" message counts.
 * WebUSB uses NotFoundError for a closed chooser alone.
 */
export function isCancelled(error: unknown, kind: 'bluetooth' | 'usb'): boolean {
  if (!(error instanceof DOMException) || error.name !== 'NotFoundError') return false;
  return kind === 'usb' || error.message.includes('User cancelled');
}

/** The browser or the visitor refused access. */
export function isRefused(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
}
