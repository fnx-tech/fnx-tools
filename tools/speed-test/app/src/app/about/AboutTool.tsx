import { AboutDialog, FENIX_UI_VERSION } from '@fenix/ui';
import iconSvg from '../../../../icon.svg?raw';
import { CLOUDFLARE_PRIVACY_URL, MLAB_PRIVACY_URL } from '../../page/PolicyLinks';
import { appWords } from '../language/appWords';
import type { Language } from '../language/languages';
import { LICENCE_URL, NAME_KEY, SOURCE_URL, WEBSITE_LABEL, WEBSITE_URL } from './aboutConstants';
import { BUILD_YEAR, type BuildInfo, buildInfo } from './buildInfo';

export interface AboutToolProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: Language;
  /** The Fenix Technology website, behind the Fenix logo. */
  companyUrl: string;
  /** Tests give their own; the page uses the build's. */
  info?: BuildInfo;
}

/** The icon is drawn in the text colour inline; as an image it needs a colour of its own, one per theme. */
function iconImage(colour: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg.replace('currentColor', colour))}`;
}

const LOGO = { light: iconImage('black'), dark: iconImage('white'), alt: '' };

/** The commit date as written in the commit (its own day), in the page's language. */
function commitDay(time: string, language: Language): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(time.slice(0, 10)));
}

/** The tool's About dialog: its name and icon, its version and last change, the site, the source and the licence. */
export function AboutTool({ open, onOpenChange, language, companyUrl, info = buildInfo }: AboutToolProps) {
  const name = appWords(NAME_KEY);
  return (
    <AboutDialog
      open={open}
      onOpenChange={onOpenChange}
      locale={language}
      productName={name}
      productLogo={LOGO}
      year={BUILD_YEAR}
      companyUrl={companyUrl}
      marketingUrl={WEBSITE_URL}
      marketingLabel={WEBSITE_LABEL}
      versionLabels={{ build: appWords('app.about.build'), released: appWords('app.about.released') }}
      versions={[
        {
          label: name,
          version: info.version,
          parentHash: info.hash,
          commitTime: info.time ? commitDay(info.time, language) : null,
        },
        // The dialog's own Fenix UI row carries the version alone; this one adds the library's build and date.
        {
          kind: 'fenix-ui',
          label: appWords('app.about.fenix-ui'),
          version: FENIX_UI_VERSION.version,
          parentHash: FENIX_UI_VERSION.parentHash,
          commitTime: FENIX_UI_VERSION.commitTime ? commitDay(FENIX_UI_VERSION.commitTime, language) : null,
        },
      ]}
      links={[
        { label: appWords('app.about.source'), href: SOURCE_URL },
        { label: appWords('app.about.licence'), href: LICENCE_URL },
        { label: appWords('start.link-mlab'), href: MLAB_PRIVACY_URL },
        { label: appWords('start.link-cloudflare'), href: CLOUDFLARE_PRIVACY_URL },
      ]}
    />
  );
}
