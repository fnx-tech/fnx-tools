import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@fenix/ui';
import type { LucideIcon } from 'lucide-react';
import { appWords } from '../app/language/appWords';

export interface NotSupportedPanelProps {
  /** What is missing, already in the reader's language ("The camera"). */
  what: string;
  reason: 'missing' | 'needs-https';
  /** The test's own icon, shown when the browser lacks what the test needs. */
  icon: LucideIcon;
}

/** Says the test cannot run here: the browser lacks what it needs, or the address is not https. */
export function NotSupportedPanel({ what, reason, icon: Icon }: NotSupportedPanelProps) {
  const title = appWords('shared.not-supported.title');
  if (reason === 'needs-https') {
    return <Empty kind="no-access" look="icon" title={title} message={appWords('shared.not-supported.needs-https', { what })} />;
  }
  // `custom` takes no title, message or icon props: Fenix draws that kind only from its sub-parts.
  return (
    <Empty kind="custom">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{appWords('shared.not-supported.missing', { what })}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
