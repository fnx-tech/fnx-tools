import { Button, Text } from '@fenix/ui';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { PermissionRefusedPanel } from '../../shared';
import { type DeviceFact, isCancelled, isRefused } from './devices';
import { FactsTable } from './FactsTable';
import { FeatureCard } from './FeatureCard';
import { type ConnectionKind, connectionSupport } from './support';
import { UnsupportedNote } from './UnsupportedNote';
import { connectionsWords as w } from './words';

interface ChooserSectionProps {
  kind: 'bluetooth' | 'usb';
  icon: LucideIcon;
  /** Opens the browser's own chooser and resolves to the facts about the chosen device. */
  choose: () => Promise<DeviceFact[]>;
}

type Outcome = 'idle' | 'asking' | 'refused' | 'failed';

function key(kind: ConnectionKind, name: string) {
  return `connections.${kind}.${name}`;
}

/** A button that opens the browser's own device chooser, then lists what the browser says about the chosen device. */
export function ChooserSection({ kind, icon, choose }: ChooserSectionProps) {
  const support = connectionSupport(kind);
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const [facts, setFacts] = useState<DeviceFact[] | null>(null);

  if (support !== 'ok') {
    return (
      <FeatureCard icon={icon} title={w(`connections.${kind}`)} note={w(key(kind, 'note'))}>
        <UnsupportedNote what={w(key(kind, 'what'))} reason={support} />
      </FeatureCard>
    );
  }

  const open = async () => {
    setOutcome('asking');
    try {
      setFacts(await choose());
      setOutcome('idle');
    } catch (error) {
      if (isCancelled(error, kind)) setOutcome('idle');
      else setOutcome(isRefused(error) ? 'refused' : 'failed');
    }
  };

  return (
    <FeatureCard icon={icon} title={w(`connections.${kind}`)} note={w(key(kind, 'note'))}>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" icon={icon} disabled={outcome === 'asking'} onClick={open}>
          {w(key(kind, 'choose'))}
        </Button>
        {outcome === 'asking' && (
          <Text as="span" role="status" tone="muted">
            {w('connections.asking')}
          </Text>
        )}
      </div>
      {outcome === 'refused' && <PermissionRefusedPanel what={w(key(kind, 'what'))} onRetry={open} />}
      {outcome === 'failed' && (
        <Text as="p" role="alert" tone="error">
          {w('connections.failed')}
        </Text>
      )}
      {facts && <FactsTable rows={facts.map((fact) => ({ label: w(fact.labelKey), value: fact.value, ltr: fact.ltr }))} />}
    </FeatureCard>
  );
}
