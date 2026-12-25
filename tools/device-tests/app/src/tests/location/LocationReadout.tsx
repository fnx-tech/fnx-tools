import { Text } from '@fenix/ui';
import { type ReactNode, useId } from 'react';

export interface LocationReadoutProps {
  label: string;
  /** Numbers inside it come wrapped left to right by the caller; a unit follows the reader's direction. */
  value: ReactNode;
}

/** One labelled reading. */
export function LocationReadout({ label, value }: LocationReadoutProps) {
  const labelId = useId();
  return (
    <>
      <dt>
        <Text as="span" tone="muted" id={labelId}>
          {label}
        </Text>
      </dt>
      <dd>
        <output aria-labelledby={labelId}>{value}</output>
      </dd>
    </>
  );
}
