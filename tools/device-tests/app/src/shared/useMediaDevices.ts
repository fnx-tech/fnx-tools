import { useEffect, useRef, useState } from 'react';
import { appWords } from '../app/language/appWords';

export type MediaDeviceKind = 'audioinput' | 'audiooutput' | 'videoinput';

export interface MediaDeviceEntry {
  /** The browser's id; empty before a permission is granted, and such a device cannot be chosen. */
  id: string;
  /** Unique within the list and stable while the list stays the same; use it as the React key. */
  key: string;
  /** The browser's name for it, or "Device {n}" until a permission lets the browser name it. */
  label: string;
}

export interface UseMediaDevicesReturn {
  devices: readonly MediaDeviceEntry[];
  /**
   * The chosen device, else the default one; `null` while no device has an id (before a permission) or the list is empty.
   * A chosen device that leaves the list is forgotten, so it is not chosen again when it comes back.
   */
  chosenId: string | null;
  /** Ignores an empty id. */
  choose: (id: string) => void;
  /** Reads the list again; call it after a permission is granted, so the names appear. */
  refresh: () => void;
}

// The browser's own entry for "whatever the system uses" carries this id.
const DEFAULT_ID = 'default';

interface RawDevice {
  id: string;
  label: string;
}

async function listOf(kind: MediaDeviceKind): Promise<RawDevice[]> {
  if (typeof navigator.mediaDevices?.enumerateDevices !== 'function') return [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((device) => device.kind === kind).map((device) => ({ id: device.deviceId, label: device.label }));
  } catch {
    return [];
  }
}

/** The devices of one kind, kept up to date when one is plugged in or out, and the one the visitor chose. */
export function useMediaDevices(kind: MediaDeviceKind): UseMediaDevicesReturn {
  const [raw, setRaw] = useState<RawDevice[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const readLatest = useRef<() => void>(() => {});

  useEffect(() => {
    let live = true;
    let lastAsked = 0;
    const read = () => {
      lastAsked += 1;
      const asked = lastAsked;
      listOf(kind)
        .then((list) => {
          // A slower, older read must not replace the list a newer one already gave.
          if (!live || asked !== lastAsked) return;
          setRaw(list);
          setPicked((current) => (current !== null && !list.some((device) => device.id === current) ? null : current));
        })
        .catch(() => {});
    };
    readLatest.current = read;
    read();
    const media = navigator.mediaDevices;
    media?.addEventListener?.('devicechange', read);
    return () => {
      live = false;
      readLatest.current = () => {};
      media?.removeEventListener?.('devicechange', read);
    };
  }, [kind]);

  const devices = raw.map((device, index) => ({
    id: device.id,
    key: device.id === '' ? `unnamed-${index}` : device.id,
    label: device.label || appWords('shared.device.unnamed', { n: index + 1 }),
  }));
  const choosable = devices.filter((device) => device.id !== '');
  const fallback = choosable.find((device) => device.id === DEFAULT_ID)?.id ?? choosable[0]?.id ?? null;
  const chosenId = picked !== null && choosable.some((device) => device.id === picked) ? picked : fallback;

  const choose = (id: string) => {
    if (id !== '') setPicked(id);
  };
  return { devices, chosenId, choose, refresh: () => readLatest.current() };
}
