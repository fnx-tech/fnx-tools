import {
  AppShell,
  AppShellFooter,
  AppShellHeader,
  AppShellTrigger,
  AppVersion,
  Button,
  Copyrights,
  Empty,
  Heading,
  LanguageSwitcher,
  NavHeader,
  NavMenu,
  ThemeToggle,
  useIsPhone,
} from '@fenix/ui';
import { House } from 'lucide-react';
import { type MouseEvent, useEffect, useState } from 'react';
import { AboutTool } from './about/AboutTool';
import { buildInfo } from './about/buildInfo';
import { HomePage } from './home/HomePage';
import { appWords } from './language/appWords';
import { LANGUAGES } from './language/languages';
import { useLanguage } from './language/useLanguage';
import type { TestDefinition } from './registry/testDefinition';
import { RouteLink } from './router/RouteLink';
import { hrefOf } from './router/routes';
import { useCurrentPath, useRoute } from './router/useRoute';
import { TestPage } from './TestPage';
import { ToolMark } from './ToolMark';
import { useTheme } from './theme/useTheme';

export interface FrameProps {
  tests: readonly TestDefinition[];
}

const CONTENT_ID = 'page-content';

/** The site's name; the same in every language. */
const SITE_NAME = 'fnx.tools';

/** The Fenix Technology website. */
const COMPANY_URL = 'https://fnx.codes';

const LANGUAGE_OPTIONS = LANGUAGES.map((value) => ({ value }));

/** The shell: the menu of tests at the start, the title and language in the header, the open page in the middle. */
export function Frame({ tests }: FrameProps) {
  const { language, setLanguage } = useLanguage();
  const { mode, setMode } = useTheme();
  const path = useCurrentPath();
  const route = useRoute();
  const test = tests.find((entry) => entry.id === route);
  const isPhone = useIsPhone();
  const [aboutOpen, setAboutOpen] = useState(false);
  const title = test ? test.words(test.titleKey) : appWords('app.title');
  const TestIcon = test?.icon;
  const subtitle = test ? (test.introKey ? test.words(test.introKey) : undefined) : appWords('app.home.intro');

  useEffect(() => {
    document.title = test ? `${title} · ${appWords('app.title')}` : title;
  }, [test, title]);

  const entries = [
    { label: appWords('app.home.title'), href: hrefOf(null), icon: House, exact: true, order: 0 },
    // NavMenu lists entries without an order by name; the numbers keep Home first and the tests in the registry's order.
    ...tests.map((entry, index) => ({
      label: entry.words(entry.titleKey),
      href: hrefOf(entry.id),
      icon: entry.icon,
      description: entry.words(entry.summaryKey),
      order: index + 1,
    })),
  ];

  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById(CONTENT_ID)?.focus();
  };

  return (
    <>
      {/* Not inside AppShell: it would come after the menu in Tab order. */}
      {/* The hiding classes sit on a wrapper: Button sets its own position, which would undo sr-only and leave an empty band. */}
      <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:start-2 focus-within:top-2 focus-within:z-(--layer-toast)">
        <Button asChild>
          <a href={`#${CONTENT_ID}`} onClick={skipToContent}>
            {appWords('app.skip')}
          </a>
        </Button>
      </div>
      <AppShell
        layout="cols"
        padded
        startPanel={{ label: appWords('app.menu.label'), persist: 'local' }}
        start={
          <NavMenu
            entries={entries}
            currentUrl={path}
            linkComponent={RouteLink}
            brand={
              <NavHeader logo={<ToolMark />} name={appWords('app.title')} subtitle={SITE_NAME} href={hrefOf(null)} locale={language} />
            }
          />
        }
        footer={
          <AppShellFooter
            locale={language}
            start={<Copyrights locale={language} companyUrl={COMPANY_URL} />}
            end={<AppVersion version={buildInfo.version} locale={language} onOpenAbout={() => setAboutOpen(true)} />}
          />
        }
        header={
          <AppShellHeader
            locale={language}
            start={
              isPhone ? (
                <>
                  <AppShellTrigger side="start" />
                  {/* The header hides the name when the row is short, which would leave the link with no name. */}
                  <NavHeader
                    logo={<ToolMark />}
                    name={appWords('app.title')}
                    href={hrefOf(null)}
                    locale={language}
                    aria-label={appWords('app.title')}
                  />
                </>
              ) : (
                <AppShellTrigger side="start" />
              )
            }
            end={
              <>
                <ThemeToggle read={() => mode} write={setMode} withSystem locale={language} />
                <LanguageSwitcher
                  value={language}
                  onChange={setLanguage}
                  languages={LANGUAGE_OPTIONS}
                  locale={language}
                  languageLabel={appWords('app.language')}
                />
              </>
            }
          />
        }
      >
        <div
          id={CONTENT_ID}
          tabIndex={-1}
          className={`flex w-full flex-col gap-4 outline-none ${test ? (test.width === 'wide' ? 'max-w-5xl' : 'max-w-3xl') : ''}`}
        >
          <Heading as="h1" size="page" icon={TestIcon ? <TestIcon aria-hidden="true" /> : <ToolMark />} subtitle={subtitle}>
            {title}
          </Heading>
          {test ? (
            <TestPage key={test.id} test={test} withIntro={false} />
          ) : route !== null ? (
            <Empty
              kind="no-results"
              look="scene"
              title={appWords('app.not-found')}
              action={
                <Button asChild>
                  <RouteLink href={hrefOf(null)}>{appWords('app.home.title')}</RouteLink>
                </Button>
              }
            />
          ) : (
            <HomePage tests={tests} />
          )}
        </div>
      </AppShell>
      <AboutTool open={aboutOpen} onOpenChange={setAboutOpen} language={language} companyUrl={COMPANY_URL} />
    </>
  );
}
