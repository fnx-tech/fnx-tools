import { TableCell, TableRow, TableView } from '@fenix/ui';
import { formatNumber } from '../../shared';
import { type ButtonCount, MOUSE_BUTTONS, type MouseButtonName } from './useMouseTest';
import { mouseWords } from './words';

export interface ButtonCountTableProps {
  counts: Readonly<Record<MouseButtonName, ButtonCount>>;
}

/** Clicks and double-clicks of each button since the page opened or the last reset. */
export function ButtonCountTable({ counts }: ButtonCountTableProps) {
  return (
    <TableView
      headers={[
        { key: 'button', label: mouseWords('mouse.counts.button'), sortable: false },
        { key: 'clicks', label: mouseWords('mouse.counts.clicks'), sortable: false },
        { key: 'double-clicks', label: mouseWords('mouse.counts.double-clicks'), sortable: false },
      ]}
      height="rows"
      resizableColumns={false}
    >
      {MOUSE_BUTTONS.map((name) => (
        <TableRow key={name}>
          <TableCell>{mouseWords(`mouse.button.${name}`)}</TableCell>
          <TableCell dir="ltr">{formatNumber(counts[name].clicks)}</TableCell>
          <TableCell dir="ltr">{formatNumber(counts[name].doubleClicks)}</TableCell>
        </TableRow>
      ))}
    </TableView>
  );
}
