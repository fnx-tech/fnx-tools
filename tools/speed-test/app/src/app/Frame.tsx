import {
  AppShell,
  AppShellFooter,
  AppShellHeader,
  AppVersion,
  Button,
  Copyrights,
  Heading,
  LanguageSwitcher,
  NavHeader,
  ThemeToggle,
} from '@fenix/ui';
import { type MouseEvent, type ReactNode, useEffect, useState } from 'react';
import { AboutTool } from './about/AboutTool';
import { buildInfo } from './about/buildInfo';
import { appWords } from './language/appWords';
import { LANGUAGES } from './language/languages';
import { useLanguage } from './language/useLanguage';
import { ToolMark } from './ToolMark';
import { useTheme } from './theme/useTheme';

export interface FrameProps {
  /** The page; it starts below the title. */
  children?: ReactNode;
}

const CONTENT_ID = 'page-content';

/** The site's name; the same in every language. */
const SITE_NAME = 'fnx.tools';

/** The Fenix Technology website. */
const COMPANY_URL = 'https://fnx.codes';

const LANGUAGE_OPTIONS = LANGUAGES.map((value) => ({ value }));

/** The shell: the tool's name and the theme and language switches in the header, the page in the middle, the credits below. */
export function Frame({ children }: FrameProps) {
  const { language, setLanguage } = useLanguage();
  const { mode, setMode } = useTheme();
  const [aboutOpen, setAboutOpen] = useState(false);
  const title = appWords('app.title');

  useEffect(() => {
    document.title = title;
  }, [title]);

  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById(CONTENT_ID)?.focus();
  };

  return (
    <>
      {/* Not inside AppShell: it would come after the header in Tab order. */}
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
              // The header hides the name when the row is short, which would leave the link with no name.
              <NavHeader
                logo={<ToolMark />}
                name={title}
                subtitle={SITE_NAME}
                href={import.meta.env.BASE_URL}
                locale={language}
                aria-label={title}
              />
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
        <div id={CONTENT_ID} tabIndex={-1} className="mx-auto flex w-full max-w-3xl flex-col gap-4 outline-none">
          <Heading as="h1" size="page">
            {title}
          </Heading>
          {children}
        </div>
      </AppShell>
      <AboutTool open={aboutOpen} onOpenChange={setAboutOpen} language={language} companyUrl={COMPANY_URL} />
    </>
  );
}
