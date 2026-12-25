import { ErrorBoundary, PageLoader, Text } from '@fenix/ui';
import { Suspense } from 'react';
import { appWords } from './language/appWords';
import { useLanguage } from './language/useLanguage';
import type { TestDefinition } from './registry/testDefinition';
import { navigate } from './router/routes';

export interface TestPageProps {
  test: TestDefinition;
  /** Draws the test's intro line above the page; the frame shows it in the page title instead, so it passes false. */
  withIntro?: boolean;
}

/** One test's page, loaded on opening; a crash in it shows Fenix's recovery screen instead of a blank page (UI-K4). */
export function TestPage({ test, withIntro = true }: TestPageProps) {
  const { language } = useLanguage();
  const { Page } = test;
  return (
    <ErrorBoundary
      resetKey={test.id}
      locale={language}
      appName={appWords('app.title')}
      onReload={() => window.location.reload()}
      onGoBack={() => navigate(null)}
    >
      {withIntro && test.introKey ? <Text as="p">{test.words(test.introKey)}</Text> : null}
      <Suspense fallback={<PageLoader fullscreen={false} label={appWords('app.loading')} locale={language} />}>
        <Page />
      </Suspense>
    </ErrorBoundary>
  );
}
