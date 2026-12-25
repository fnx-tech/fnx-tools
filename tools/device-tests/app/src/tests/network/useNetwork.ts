import { useEffect, useState } from 'react';

/** Network Information API; TypeScript's DOM types do not include it. Chromium only. */
interface NetworkInformation extends EventTarget {
  effectiveType?: string;
  /** Mbit/s, rounded by the browser. */
  downlink?: number;
  /** Milliseconds, rounded by the browser. */
  rtt?: number;
  saveData?: boolean;
  type?: string;
}

/** Each field is undefined where the browser does not give it. */
export interface ConnectionEstimate {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  type?: string;
}

export interface NetworkState {
  online: boolean;
  /** Null when the browser has no Network Information API at all. */
  estimate: ConnectionEstimate | null;
}

function connectionOf(): NetworkInformation | undefined {
  return (navigator as Navigator & { connection?: NetworkInformation }).connection;
}

function readEstimate(): ConnectionEstimate | null {
  const connection = connectionOf();
  if (!connection) return null;
  const { effectiveType, downlink, rtt, saveData, type } = connection;
  return { effectiveType, downlink, rtt, saveData, type };
}

/** Online state and the browser's connection estimates, kept current on the `online`, `offline` and connection `change` events. */
export function useNetwork(): NetworkState {
  const [online, setOnline] = useState(navigator.onLine);
  const [estimate, setEstimate] = useState(readEstimate);

  useEffect(() => {
    const connection = connectionOf();
    const updateOnline = () => setOnline(navigator.onLine);
    const updateEstimate = () => setEstimate(readEstimate());
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    connection?.addEventListener('change', updateEstimate);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      connection?.removeEventListener('change', updateEstimate);
    };
  }, []);

  return { online, estimate };
}
