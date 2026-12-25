import { TableCell, TableRow, TableView, Text } from '@fenix/ui';
import { formatNumber } from '../../shared';
import type { PadSnapshot } from './useGamepads';
import { gamepadWords } from './words';

export interface RawReadingsProps {
  pad: PadSnapshot;
}

/** Every axis and button as the browser reports it, for controllers without the standard layout. */
export function RawReadings({ pad }: RawReadingsProps) {
  const rows = [
    ...pad.axes.map((value, number) => ({
      label: gamepadWords('gamepad.raw.axis', { number: formatNumber(number) }),
      value,
      pressed: false,
    })),
    ...pad.buttons.map((button, number) => ({
      label: gamepadWords('gamepad.raw.button', { number: formatNumber(number) }),
      value: button.value,
      pressed: button.pressed,
    })),
  ];
  return (
    <TableView
      headers={[
        { key: 'input', label: gamepadWords('gamepad.raw.input'), sortable: false },
        { key: 'value', label: gamepadWords('gamepad.raw.value'), sortable: false },
      ]}
      height="rows"
      resizableColumns={false}
    >
      {rows.map((row) => (
        <TableRow key={row.label} data-pressed={row.pressed}>
          <TableCell>{row.label}</TableCell>
          <TableCell>
            <Text as="span" numeric dir="ltr" weight={row.pressed ? 'semibold' : undefined}>
              {formatNumber(row.value, { decimals: 2 })}
            </Text>
          </TableCell>
        </TableRow>
      ))}
    </TableView>
  );
}
