import { Card, CardDescription, CardHeader, CardTitle, ResponsiveGrid } from '@fenix/ui';
import type { TestDefinition } from '../registry/testDefinition';
import { TestLink } from '../router/TestLink';

export interface HomePageProps {
  tests: readonly TestDefinition[];
}

/** The one-click path through every test; its card spans the whole row. */
const CHECK_ID = 'device-check';

/** A card per test, in the order of the menu; the whole card is the link that opens the test. */
export function HomePage({ tests }: HomePageProps) {
  return (
    <ResponsiveGrid itemMinWidth={240}>
      {tests.map((test) => {
        const Icon = test.icon;
        const title = test.words(test.titleKey);
        const isCheck = test.id === CHECK_ID;
        return (
          <Card
            key={test.id}
            asChild
            interactive
            edge={isCheck}
            tone={isCheck ? 'primary' : undefined}
            className={isCheck ? 'col-span-full' : undefined}
          >
            <TestLink id={test.id}>
              <CardHeader>
                <CardTitle>
                  <Icon aria-hidden="true" />
                  {title}
                </CardTitle>
                <CardDescription>{test.words(test.summaryKey)}</CardDescription>
              </CardHeader>
            </TestLink>
          </Card>
        );
      })}
    </ResponsiveGrid>
  );
}
