import { Card, CardContent, CardDescription, CardHeader, CardTitle, Stack, TableCell, TableRow, TableView, Text } from '@fenix/ui';
import type { ReactNode } from 'react';
import { formatNumber, NumberPhrase } from '../../shared';
import { useNetwork } from './useNetwork';
import { networkWords as w } from './words';

interface Row {
  label: string;
  content: ReactNode;
  /** Names and codes keep left-to-right order inside an Arabic page. */
  ltr?: boolean;
}

/** `undefined` from a present API means the browser did not give that one fact. */
function given(value: ReactNode | undefined, present: boolean): ReactNode {
  if (!present) return w('network.missing');
  return value ?? w('network.not-given');
}

/** Whether the browser is online now, and its own estimates of the connection. */
export function NetworkPage() {
  const { online, estimate } = useNetwork();
  const present = estimate !== null;

  const rows: Row[] = [
    { label: w('network.status'), content: w(online ? 'network.online' : 'network.offline') },
    {
      label: w('network.speed-class'),
      content: given(estimate?.effectiveType, present),
      ltr: estimate?.effectiveType !== undefined,
    },
    {
      label: w('network.downlink'),
      content: given(
        estimate?.downlink === undefined ? undefined : (
          <NumberPhrase words={w} wordKey="network.downlink-value" values={{ mbps: formatNumber(estimate.downlink, { maxDecimals: 3 }) }} />
        ),
        present,
      ),
    },
    {
      label: w('network.rtt'),
      content: given(
        estimate?.rtt === undefined ? undefined : (
          <NumberPhrase words={w} wordKey="network.rtt-value" values={{ ms: formatNumber(estimate.rtt) }} />
        ),
        present,
      ),
    },
    {
      label: w('network.data-saver'),
      content: given(estimate?.saveData === undefined ? undefined : w(estimate.saveData ? 'network.on' : 'network.off'), present),
    },
    { label: w('network.type'), content: given(estimate?.type, present), ltr: estimate?.type !== undefined },
  ];

  return (
    <Stack gap="md">
      <Card>
        <CardHeader>
          <CardTitle>{w('network.card.title')}</CardTitle>
          <CardDescription>{w('network.no-speed-test')}</CardDescription>
        </CardHeader>
        <CardContent>
          <TableView
            headers={[
              { key: 'property', label: w('network.property'), sortable: false },
              { key: 'value', label: w('network.value'), sortable: false },
            ]}
            height="rows"
            resizableColumns={false}
          >
            {rows.map((row) => (
              <TableRow key={row.label}>
                <TableCell>{row.label}</TableCell>
                <TableCell>
                  <Text numeric dir={row.ltr ? 'ltr' : undefined}>
                    {row.content}
                  </Text>
                </TableCell>
              </TableRow>
            ))}
          </TableView>
        </CardContent>
      </Card>
    </Stack>
  );
}
