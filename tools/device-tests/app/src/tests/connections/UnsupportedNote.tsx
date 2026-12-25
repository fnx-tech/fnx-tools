import { Text } from '@fenix/ui';
import { appWords } from '../../app/language/appWords';

interface UnsupportedNoteProps {
  /** What is missing, already in the reader's language ("Bluetooth"). */
  what: string;
  reason: 'missing' | 'needs-https';
}

/** One muted line in a feature card, where the full not-supported panel would leave a tall empty card. */
export function UnsupportedNote({ what, reason }: UnsupportedNoteProps) {
  return (
    <Text as="p" role="status" tone="muted" data-unsupported>
      {appWords(reason === 'missing' ? 'shared.not-supported.missing' : 'shared.not-supported.needs-https', { what })}
    </Text>
  );
}
