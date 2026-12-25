import { Button, Row, Text } from '@fenix/ui';
import { appWords } from '../app/language/appWords';

/** M-Lab's privacy policy. */
export const MLAB_PRIVACY_URL = 'https://www.measurementlab.net/privacy/';

/** Cloudflare's privacy policy. */
export const CLOUDFLARE_PRIVACY_URL = 'https://www.cloudflare.com/privacypolicy/';

const LINKS = [
  { url: MLAB_PRIVACY_URL, nameKey: 'start.link-mlab', shortKey: 'start.privacy-mlab' },
  { url: CLOUDFLARE_PRIVACY_URL, nameKey: 'start.link-cloudflare', shortKey: 'start.privacy-cloudflare' },
] as const;

export interface PolicyLinksProps {
  /** One short line after "Privacy policies:", each link showing only the company's name; its spoken name stays whole. */
  short?: boolean;
}

/** The two privacy policies, each opening in a new tab. */
export function PolicyLinks({ short = false }: PolicyLinksProps) {
  return (
    <Row gap={short ? 'sm' : 'md'} className="gap-y-0">
      {short && (
        <Text size="sm" tone="muted">
          {appWords('start.privacy')}
        </Text>
      )}
      {LINKS.map((link) => (
        <Button key={link.url} asChild variant="link" touch className={short ? 'min-w-11' : undefined}>
          <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={short ? appWords(link.nameKey) : undefined}>
            {appWords(short ? link.shortKey : link.nameKey)}
          </a>
        </Button>
      ))}
    </Row>
  );
}
