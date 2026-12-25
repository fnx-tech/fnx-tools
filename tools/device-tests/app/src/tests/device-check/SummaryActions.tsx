import { Button, copyToClipboard } from '@fenix/ui';
import { deviceCheckWords as w } from './words';

export interface SummaryActionsProps {
  /** The summary as plain text. */
  text: string;
  /** Told whether Copy worked; the page shows the outcome under the table. */
  onCopied: (copied: boolean) => void;
}

/** Copy and "Save as text file"; the file is made in the browser and nothing is sent anywhere. */
export function SummaryActions({ text, onCopied }: SummaryActionsProps) {
  const save = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'device-check.txt';
    document.body.append(link);
    link.click();
    link.remove();
    // Older Safari drops the download if the URL is revoked during the click.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={async () => onCopied(await copyToClipboard(text))}>
        {w('device-check.copy')}
      </Button>
      <Button type="button" onClick={save}>
        {w('device-check.save')}
      </Button>
    </>
  );
}
