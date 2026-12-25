export type ConnectionKind = 'bluetooth' | 'usb' | 'nfc';

export type ConnectionSupport = 'ok' | 'missing' | 'needs-https';

const PRESENT: Record<ConnectionKind, () => boolean> = {
  bluetooth: () => 'bluetooth' in navigator,
  usb: () => 'usb' in navigator,
  nfc: () => 'NDEFReader' in window,
};

/** All three are offered only on https or localhost, and only by some browsers (Chromium on Android for NFC). */
export function connectionSupport(kind: ConnectionKind): ConnectionSupport {
  if (window.isSecureContext === false) return 'needs-https';
  return PRESENT[kind]() ? 'ok' : 'missing';
}
