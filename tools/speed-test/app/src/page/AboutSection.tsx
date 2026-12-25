import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Button, Card, CardContent, Stack, Text } from '@fenix/ui';
import { appWords } from '../app/language/appWords';
import { PolicyLinks } from './PolicyLinks';

/** The Cloudflare library's repository. */
export const CLOUDFLARE_LIBRARY_URL = 'https://github.com/cloudflare/speedtest';

/** The M-Lab library's repository. */
export const MLAB_LIBRARY_URL = 'https://github.com/m-lab/ndt7-js';

/** Each figure's name and what it means for the visitor. */
const NUMBERS = [
  { labelKey: 'result.download', helpKey: 'help.download' },
  { labelKey: 'result.upload', helpKey: 'help.upload' },
  { labelKey: 'result.delay', helpKey: 'help.delay' },
  { labelKey: 'result.jitter', helpKey: 'help.jitter' },
  { labelKey: 'result.resent', helpKey: 'help.resent' },
] as const;

/** How the numbers are measured, what each means, why they differ, who receives what and the credits; folded until opened. */
export function AboutSection() {
  return (
    <Card>
      <CardContent>
        <Accordion type="single" collapsible>
          <AccordionItem value="about">
            <AccordionTrigger>{appWords('about.title')}</AccordionTrigger>
            <AccordionContent>
              <Stack gap="lg">
                <Stack gap="sm">
                  <Text as="h4" weight="semibold">
                    {appWords('about.how-title')}
                  </Text>
                  <Text as="p">{appWords('about.how-nearby')}</Text>
                  <Text as="p">{appWords('about.how-abroad')}</Text>
                </Stack>
                <Stack gap="sm">
                  <Text as="h4" weight="semibold">
                    {appWords('about.numbers-title')}
                  </Text>
                  <dl className="flex flex-col gap-3">
                    {NUMBERS.map((number) => (
                      <div key={number.labelKey} className="flex flex-col gap-0.5">
                        <dt>
                          <Text weight="medium">{appWords(number.labelKey)}</Text>
                        </dt>
                        <dd>
                          <Text tone="muted">{appWords(number.helpKey)}</Text>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Stack>
                <Stack gap="sm">
                  <Text as="h4" weight="semibold">
                    {appWords('about.why-title')}
                  </Text>
                  <Text as="p">{appWords('about.why-body')}</Text>
                </Stack>
                <Stack gap="sm">
                  <Text as="h4" weight="semibold">
                    {appWords('about.who-title')}
                  </Text>
                  <Text as="p">{appWords('about.who-data')}</Text>
                  <Text as="p">{appWords('about.who-cloudflare')}</Text>
                  <Text as="p">{appWords('about.who-mlab')}</Text>
                  <PolicyLinks />
                </Stack>
                <Stack gap="sm">
                  <Text as="h4" weight="semibold">
                    {appWords('about.credits-title')}
                  </Text>
                  <Text as="p">{appWords('about.credit-cloudflare')}</Text>
                  <Button asChild variant="link" touch>
                    <a href={CLOUDFLARE_LIBRARY_URL} target="_blank" rel="noopener noreferrer">
                      {appWords('about.link-cloudflare')}
                    </a>
                  </Button>
                  <Text as="p">{appWords('about.credit-mlab')}</Text>
                  <Button asChild variant="link" touch>
                    <a href={MLAB_LIBRARY_URL} target="_blank" rel="noopener noreferrer">
                      {appWords('about.link-mlab')}
                    </a>
                  </Button>
                </Stack>
              </Stack>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
