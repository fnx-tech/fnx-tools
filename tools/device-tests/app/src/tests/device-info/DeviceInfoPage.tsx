import { Button, Card, CardContent, copyToClipboard, Stack, TableCell, TableRow, TableView, Text, useDeviceCapabilities } from '@fenix/ui';
import { Copy } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { formatNumber, NumberPhrase } from '../../shared';
import { useDeviceFacts } from './useDeviceFacts';
import { deviceInfoWords as w } from './words';

/** Chrome never reports more than this many GB of memory. */
const MEMORY_CAP_GB = 8;

/** Shorter side, in CSS pixels, below which a mobile device counts as a phone. */
const PHONE_SHORT_SIDE = 600;

interface Row {
  label: string;
  /** Undefined while being read; null when the browser does not share it. */
  value: string | null | undefined;
  /** Names, numbers and codes; phrases in the reader's language keep its direction. */
  ltr: boolean;
  /** The value with its number kept left to right inside a phrase in the reader's language. */
  shownValue?: ReactNode;
}

function phraseRow(label: string, key: string, name: string, value: number | null | undefined): Row {
  if (value == null) return { label, value, ltr: false };
  // Memory and speed can be fractions such as 0.25 GB or 1.45 Mb/s.
  const number = formatNumber(value, { maxDecimals: 3 });
  return {
    label,
    value: w(key, { [name]: number }),
    ltr: false,
    shownValue: <NumberPhrase words={w} wordKey={key} values={{ [name]: number }} />,
  };
}

/** Decimal gigabytes (10^9 bytes), as the "GB" label says, to one decimal. */
function gigabytes(bytes: number) {
  return Number(formatNumber(bytes / 1e9, { maxDecimals: 1 }));
}

/** What the browser tells about the device in a table, read on the device only, with a copy of it as text. */
export function DeviceInfoPage() {
  const facts = useDeviceFacts();
  const { isMobileDevice, screenWidth, screenHeight } = useDeviceCapabilities();
  const [copied, setCopied] = useState<boolean | null>(null);

  const deviceType = !isMobileDevice
    ? 'device-info.computer'
    : Math.min(screenWidth, screenHeight) < PHONE_SHORT_SIDE
      ? 'device-info.phone'
      : 'device-info.tablet';
  const yesNo = (value: boolean) => w(value ? 'device-info.yes' : 'device-info.no');

  const memoryCapped = facts.memoryGb !== null && facts.memoryGb >= MEMORY_CAP_GB;

  const rows: Row[] = [
    { label: w('device-info.browser'), value: facts.browser, ltr: true },
    { label: w('device-info.system'), value: facts.system, ltr: true },
    { label: w('device-info.device-type'), value: w(deviceType), ltr: false },
    { label: w('device-info.model'), value: facts.model === undefined ? undefined : (facts.model?.name ?? null), ltr: true },
    { label: w('device-info.threads'), value: facts.threads === null ? null : formatNumber(facts.threads), ltr: true },
    phraseRow(w('device-info.memory'), memoryCapped ? 'device-info.memory-capped' : 'device-info.memory-value', 'gb', facts.memoryGb),
    { label: w('device-info.languages'), value: facts.languages, ltr: true },
    { label: w('device-info.time-zone'), value: facts.timeZone, ltr: true },
    { label: w('device-info.online'), value: yesNo(facts.online), ltr: false },
    ...(facts.connectionType === null ? [] : [{ label: w('device-info.connection'), value: facts.connectionType, ltr: true }]),
    { label: w('device-info.speed-class'), value: facts.speedClass, ltr: true },
    phraseRow(w('device-info.speed'), 'device-info.speed-value', 'mbps', facts.downlinkMbps),
    { label: w('device-info.cookies'), value: yesNo(facts.cookies), ltr: false },
    phraseRow(
      w('device-info.storage'),
      'device-info.storage-value',
      'gb',
      facts.quotaBytes == null ? facts.quotaBytes : gigabytes(facts.quotaBytes),
    ),
    { label: w('device-info.graphics'), value: facts.graphicsCard, ltr: true },
  ];

  const shown = (row: Row) => (row.value === undefined ? w('device-info.reading') : (row.value ?? w('device-info.not-shared')));

  const copy = async () => {
    setCopied(await copyToClipboard(rows.map((row) => `${row.label}: ${shown(row)}`).join('\n')));
  };

  return (
    <Stack gap="md">
      <Card>
        <CardContent>
          <TableView
            headers={[
              { key: 'property', label: w('device-info.property'), sortable: false },
              { key: 'value', label: w('device-info.value'), sortable: false },
            ]}
            height="rows"
            resizableColumns={false}
          >
            {rows.map((row) => (
              <TableRow key={row.label}>
                <TableCell>{row.label}</TableCell>
                <TableCell>
                  <Text numeric dir={row.ltr && row.value != null ? 'ltr' : undefined}>
                    {row.shownValue ?? shown(row)}
                  </Text>
                </TableCell>
              </TableRow>
            ))}
          </TableView>
          {facts.systemVersionHidden && (
            <Text as="p" tone="muted">
              {w('device-info.version-hidden')}
            </Text>
          )}
          {facts.model?.kind === 'apple' && (
            <Text as="p" tone="muted">
              {w('device-info.model-apple')}
            </Text>
          )}
          {facts.model?.kind === 'code' && (
            <Text as="p" tone="muted">
              {w('device-info.model-code-note')}
            </Text>
          )}
          {memoryCapped && (
            <Text as="p" tone="muted">
              {w('device-info.memory-cap-note')}
            </Text>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" icon={Copy} onClick={copy}>
              {w('device-info.copy')}
            </Button>
          </div>
          {copied !== null && (
            <Text as="p" role="status" tone={copied ? 'muted' : 'error'}>
              {w(copied ? 'device-info.copied' : 'device-info.copy-failed')}
            </Text>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
