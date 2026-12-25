import { TableCell, TableRow, TableView, Text } from '@fenix/ui';
import { connectionsWords as w } from './words';

export interface FactRow {
  label: string;
  value: string | null;
  ltr: boolean;
}

/** Facts as the browser gave them, in a Property / Value table. */
export function FactsTable({ rows }: { rows: readonly FactRow[] }) {
  return (
    <TableView
      headers={[
        { key: 'property', label: w('connections.property'), sortable: false },
        { key: 'value', label: w('connections.value'), sortable: false },
      ]}
      height="rows"
      resizableColumns={false}
    >
      {rows.map((row) => (
        <TableRow key={row.label}>
          <TableCell>{row.label}</TableCell>
          <TableCell>
            <Text numeric dir={row.ltr && row.value !== null ? 'ltr' : undefined}>
              {row.value ?? w('connections.not-given')}
            </Text>
          </TableCell>
        </TableRow>
      ))}
    </TableView>
  );
}
