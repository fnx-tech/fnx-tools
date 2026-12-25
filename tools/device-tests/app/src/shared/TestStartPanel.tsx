import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Row } from '@fenix/ui';
import type { LucideIcon } from 'lucide-react';
import { appWords } from '../app/language/appWords';

export interface TestStartPanelProps {
  /** The test's own icon, the same one the menu shows. */
  icon: LucideIcon;
  /** What happens after Start, in a few words. */
  title: string;
  /** What to do and what the visitor will see, in one or two sentences. */
  description: string;
  onStart: () => void;
  /** Shows the button busy while the browser asks for the permission. */
  busy?: boolean;
  /** Replaces "Start" when the test begins with another action. */
  startLabel?: string;
  /** Shown beside the busy Start so the visitor can leave a permission request the browser never answers. */
  onCancel?: () => void;
}

/**
 * A test before it starts: its mark, what it will do, and the one primary Start button. It sits inside the card where the
 * test's live view will appear, so the page does not jump when the test starts.
 */
export function TestStartPanel({ icon: Icon, title, description, onStart, busy = false, startLabel, onCancel }: TestStartPanelProps) {
  return (
    <Empty kind="custom" bordered={false}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-16">
          <Icon aria-hidden="true" className="size-8 text-primary-text" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Row gap="sm">
          <Button type="button" size="xl" loading={busy} onClick={onStart}>
            {startLabel ?? appWords('shared.start')}
          </Button>
          {busy && onCancel && (
            <Button type="button" size="xl" variant="outline" onClick={onCancel}>
              {appWords('shared.cancel')}
            </Button>
          )}
        </Row>
      </EmptyContent>
    </Empty>
  );
}
