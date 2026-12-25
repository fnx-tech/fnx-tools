import { useEffect, useState } from 'react';
import { type BrowserFacts, type DeviceModel, readBrowserFacts, readDeviceModel, readGraphicsCard } from './browserFacts';

/** Network Information API; TypeScript's DOM types do not include it. Chromium only. */
interface NetworkInformation extends EventTarget {
  type?: string;
  effectiveType?: string;
  /** Mbit/s, rounded by the browser. */
  downlink?: number;
}

type NavigatorExtras = Navigator & { deviceMemory?: number; connection?: NetworkInformation };

/** Undefined while still being read; null when the browser does not share it. */
export interface DeviceFacts extends BrowserFacts {
  threads: number | null;
  memoryGb: number | null;
  languages: string | null;
  timeZone: string | null;
  online: boolean;
  /** The real link (wifi, cellular, ethernet); null where the browser gives none, which is most browsers. */
  connectionType: string | null;
  /** The browser's guess from recent speed ("4g"), not the link. */
  speedClass: string | null;
  downlinkMbps: number | null;
  cookies: boolean;
  quotaBytes: number | null | undefined;
  graphicsCard: string | null | undefined;
  model: DeviceModel | null | undefined;
}

function readConnection(connection: NetworkInformation | undefined) {
  return {
    connectionType: connection?.type ?? null,
    speedClass: connection?.effectiveType ?? null,
    downlinkMbps: connection?.downlink ?? null,
  };
}

/** What the browser reports about the device, kept current for online status and connection. */
export function useDeviceFacts(): DeviceFacts {
  const extras = navigator as NavigatorExtras;
  const [online, setOnline] = useState(navigator.onLine);
  const [connection, setConnection] = useState(() => readConnection(extras.connection));
  const [names, setNames] = useState<BrowserFacts>({ browser: null, system: null, systemVersionHidden: false });
  const [quotaBytes, setQuotaBytes] = useState<number | null | undefined>(undefined);
  const [graphicsCard, setGraphicsCard] = useState<string | null | undefined>(undefined);
  const [model, setModel] = useState<DeviceModel | null | undefined>(undefined);

  useEffect(() => {
    let left = false;
    readBrowserFacts().then((found) => {
      if (!left) setNames(found);
    });
    readDeviceModel().then(
      (found) => !left && setModel(found),
      () => !left && setModel(null),
    );
    const storage = navigator.storage as StorageManager | undefined;
    if (storage?.estimate) {
      storage.estimate().then(
        (estimate) => !left && setQuotaBytes(estimate.quota ?? null),
        () => !left && setQuotaBytes(null),
      );
    } else {
      setQuotaBytes(null);
    }
    setGraphicsCard(readGraphicsCard());

    const network = (navigator as NavigatorExtras).connection;
    const updateOnline = () => setOnline(navigator.onLine);
    const updateConnection = () => setConnection(readConnection(network));
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    network?.addEventListener('change', updateConnection);
    return () => {
      left = true;
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      network?.removeEventListener('change', updateConnection);
    };
  }, []);

  return {
    ...names,
    threads: navigator.hardwareConcurrency || null,
    memoryGb: extras.deviceMemory ?? null,
    languages: navigator.languages?.length ? navigator.languages.join(', ') : navigator.language || null,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
    online,
    ...connection,
    cookies: navigator.cookieEnabled,
    quotaBytes,
    graphicsCard,
    model,
  };
}
