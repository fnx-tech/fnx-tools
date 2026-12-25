import { Button, Text } from '@fenix/ui';
import { Nfc } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { appWords } from '../../app/language/appWords';
import { PermissionRefusedPanel } from '../../shared';
import { FactsTable } from './FactsTable';
import { FeatureCard } from './FeatureCard';
import { connectionSupport } from './support';
import { UnsupportedNote } from './UnsupportedNote';
import { connectionsWords as w } from './words';

/** The part of Web NFC this page uses; TypeScript's DOM types do not include it. */
interface NdefReader extends EventTarget {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
}

interface NdefReadingEvent extends Event {
  serialNumber: string;
  message: { records: readonly unknown[] };
}

interface Tag {
  serial: string | null;
  records: number;
}

type Outcome = 'idle' | 'scanning' | 'refused' | 'failed';

/** Scans for NFC tags while running and shows the last tag seen: its serial number and how many records it holds. */
export function NfcSection() {
  const support = connectionSupport('nfc');
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const [tag, setTag] = useState<Tag | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  if (support !== 'ok') {
    return (
      <FeatureCard icon={Nfc} title={w('connections.nfc')} note={w('connections.nfc.note')}>
        <UnsupportedNote what={w('connections.nfc.what')} reason={support} />
      </FeatureCard>
    );
  }

  const stop = () => {
    abort.current?.abort();
    abort.current = null;
    setOutcome('idle');
  };

  const start = async () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setTag(null);
    try {
      // `NDEFReader` is Chrome-only and missing from the DOM types; support was checked above.
      const Reader = (window as unknown as { NDEFReader: new () => NdefReader }).NDEFReader;
      const reader = new Reader();
      reader.addEventListener('reading', (event) => {
        if (controller.signal.aborted) return;
        const { serialNumber, message } = event as NdefReadingEvent;
        setTag({ serial: serialNumber || null, records: message.records.length });
      });
      await reader.scan({ signal: controller.signal });
      if (!controller.signal.aborted) setOutcome('scanning');
    } catch (error) {
      if (controller.signal.aborted) return;
      abort.current = null;
      const refused = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      setOutcome(refused ? 'refused' : 'failed');
    }
  };

  return (
    <FeatureCard icon={Nfc} title={w('connections.nfc')} note={w('connections.nfc.note')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={outcome === 'scanning' ? stop : start}>
          {appWords(outcome === 'scanning' ? 'shared.stop' : 'shared.start')}
        </Button>
        {outcome === 'scanning' && (
          <Text as="span" role="status" tone="muted">
            {w('connections.nfc.scanning')}
          </Text>
        )}
      </div>
      {outcome === 'refused' && <PermissionRefusedPanel what={w('connections.nfc.what')} onRetry={start} />}
      {outcome === 'failed' && (
        <Text as="p" role="alert" tone="error">
          {w('connections.failed')}
        </Text>
      )}
      {tag && (
        <FactsTable
          rows={[
            { label: w('connections.serial'), value: tag.serial, ltr: true },
            { label: w('connections.records'), value: String(tag.records), ltr: true },
          ]}
        />
      )}
    </FeatureCard>
  );
}
