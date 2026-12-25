import { Alert, AlertDescription, Button, Text } from '@fenix/ui';
import { appWords } from '../app/language/appWords';

export interface PermissionRefusedPanelProps {
  /** What was refused, already in the reader's language ("the camera"). */
  what: string;
  /** Asks for the permission again. */
  onRetry: () => void;
}

/** Says the browser refused a permission, how to allow it, and offers to ask again. */
export function PermissionRefusedPanel({ what, onRetry }: PermissionRefusedPanelProps) {
  return (
    <Alert tone="error">
      <Text as="p" weight="semibold">
        {appWords('shared.permission.title')}
      </Text>
      <AlertDescription>{appWords('shared.permission.body', { what })}</AlertDescription>
      <Button type="button" variant="outline" onClick={onRetry}>
        {appWords('shared.permission.retry')}
      </Button>
    </Alert>
  );
}
