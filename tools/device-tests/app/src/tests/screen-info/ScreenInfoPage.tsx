import { Button, Card, CardContent, copyToClipboard, Stack, TableCell, TableRow, TableView, Text, useDeviceCapabilities } from '@fenix/ui';
import { Copy } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { formatNumber, NumberPhrase } from '../../shared';
import { useRefreshRate } from './useRefreshRate';
import { type ScreenFacts, useScreenFacts } from './useScreenFacts';
import { screenInfoWords as w } from './words';

/** The names people know for each `color-gamut` value. */
const COLOUR_RANGE_KEYS: Record<NonNullable<ScreenFacts['colourRange']>, string> = {
  srgb: 'screen-info.colour-range.srgb',
  p3: 'screen-info.colour-range.p3',
  rec2020: 'screen-info.colour-range.rec2020',
};

interface Row {
  label: string;
  value: string;
  /** Plain numbers and codes; phrases in the reader's language keep its direction. */
  ltr: boolean;
  /** What the table shows when it is more than `value`, which stays the copied text. */
  display?: ReactNode;
}

/** The screen's reported facts in a table, with a measured refresh rate and a copy of it all as text. */
export function ScreenInfoPage() {
  const facts = useScreenFacts();
  const { screenWidth, screenHeight } = useDeviceCapabilities();
  const { hz, highest } = useRefreshRate();
  const [copied, setCopied] = useState<boolean | null>(null);
  const unknown = w('screen-info.unknown');
  const side = facts.orientation?.type.startsWith('portrait') ? 'screen-info.portrait' : 'screen-info.landscape';
  const realWidth = facts.screenSize.width * facts.pixelRatio;
  const realHeight = facts.screenSize.height * facts.pixelRatio;

  const rows: Row[] = [
    { label: w('screen-info.pixel-ratio'), value: formatNumber(facts.pixelRatio, { maxDecimals: 3 }), ltr: true },
    {
      label: w('screen-info.screen-size'),
      value: w('screen-info.size-value', { width: formatNumber(facts.screenSize.width), height: formatNumber(facts.screenSize.height) }),
      ltr: true,
    },
    {
      label: w('screen-info.real-pixels'),
      value: w('screen-info.size-value', { width: formatNumber(realWidth), height: formatNumber(realHeight) }),
      ltr: true,
    },
    {
      label: w('screen-info.window'),
      value: w('screen-info.size-value', { width: formatNumber(screenWidth), height: formatNumber(screenHeight) }),
      ltr: true,
    },
    {
      label: w('screen-info.colour-depth'),
      value: facts.colourDepth === null ? unknown : w('screen-info.colour-depth-value', { bits: formatNumber(facts.colourDepth) }),
      ltr: false,
      display:
        facts.colourDepth === null ? undefined : (
          <NumberPhrase words={w} wordKey="screen-info.colour-depth-value" values={{ bits: facts.colourDepth }} />
        ),
    },
    {
      label: w('screen-info.colour-range'),
      value: facts.colourRange === null ? unknown : w(COLOUR_RANGE_KEYS[facts.colourRange]),
      ltr: facts.colourRange !== null,
    },
    { label: w('screen-info.hdr'), value: w(facts.hdr ? 'screen-info.yes' : 'screen-info.no'), ltr: false },
    {
      label: w('screen-info.orientation'),
      value: facts.orientation
        ? w('screen-info.orientation-value', { side: w(side), angle: `${formatNumber(facts.orientation.angle)}°` })
        : unknown,
      ltr: false,
      display: facts.orientation ? (
        <NumberPhrase
          words={w}
          wordKey="screen-info.orientation-value"
          values={{ angle: `${formatNumber(facts.orientation.angle)}°` }}
          plain={{ side: w(side) }}
        />
      ) : undefined,
    },
    { label: w('screen-info.touch-points'), value: formatNumber(facts.touchPoints), ltr: true },
    {
      label: w('screen-info.refresh-rate'),
      value: hz === null ? w('screen-info.measuring') : w('screen-info.refresh-value', { hz: formatNumber(hz) }),
      ltr: false,
      display: hz === null ? undefined : <NumberPhrase words={w} wordKey="screen-info.refresh-value" values={{ hz }} />,
    },
    {
      label: w('screen-info.refresh-highest'),
      value: highest === null ? w('screen-info.measuring') : w('screen-info.refresh-highest-value', { hz: formatNumber(highest) }),
      ltr: false,
      display:
        highest === null ? undefined : <NumberPhrase words={w} wordKey="screen-info.refresh-highest-value" values={{ hz: highest }} />,
    },
  ];

  const copy = async () => {
    setCopied(await copyToClipboard(rows.map((row) => `${row.label}: ${row.value}`).join('\n')));
  };

  return (
    <Stack gap="md">
      <Card>
        <CardContent>
          <TableView
            headers={[
              { key: 'property', label: w('screen-info.property'), sortable: false },
              { key: 'value', label: w('screen-info.value'), sortable: false },
            ]}
            height="rows"
            resizableColumns={false}
          >
            {rows.map((row) => (
              <TableRow key={row.label}>
                <TableCell>{row.label}</TableCell>
                <TableCell>
                  <Text numeric dir={row.ltr ? 'ltr' : undefined}>
                    {row.display ?? row.value}
                  </Text>
                </TableCell>
              </TableRow>
            ))}
          </TableView>
          <Text as="p" size="sm" tone="muted">
            {w('screen-info.zoom-note')}
          </Text>
          <Text as="p" size="sm" tone="muted">
            {w('screen-info.refresh-note')}
          </Text>
          <Text as="p" size="sm" tone="muted">
            {w('screen-info.refresh-highest-note')}
          </Text>
          <div className="flex flex-wrap gap-2">
            <Button type="button" icon={Copy} onClick={copy}>
              {w('screen-info.copy')}
            </Button>
          </div>
          {copied !== null && (
            <Text as="p" role="status" tone={copied ? 'muted' : 'error'}>
              {w(copied ? 'screen-info.copied' : 'screen-info.copy-failed')}
            </Text>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
