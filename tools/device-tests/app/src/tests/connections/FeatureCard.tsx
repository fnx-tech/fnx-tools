import { Card, CardContent, CardDescription, CardHeader, CardTitle, Row, Stack } from '@fenix/ui';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  /** What pressing the card's button does. */
  note: string;
  children: ReactNode;
}

/** One connection feature: its mark and name, what its button does, then the button and what came of it. */
export function FeatureCard({ icon: Icon, title, note, children }: FeatureCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Row gap="sm">
            <Icon aria-hidden="true" className="size-5 text-primary-text" />
            {title}
          </Row>
        </CardTitle>
        <CardDescription>{note}</CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="sm">{children}</Stack>
      </CardContent>
    </Card>
  );
}
