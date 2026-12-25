import { FENIX_UI_VERSION } from '@fenix/ui';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { LANGUAGE_STORAGE_KEY, resetLanguage } from '../language/languageStore';
import { AboutTool } from './AboutTool';
import { buildInfo } from './buildInfo';

function startIn(language: 'en' | 'ar') {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguage();
  window.history.replaceState(null, '', '/speed-test/');
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
  resetLanguage();
});

function openVersions() {
  fireEvent.click(screen.getByRole('button', { name: /Versions|الإصدارات/ }));
}

describe('footer version', () => {
  it('shows the build version and opens the About dialog when pressed', () => {
    startIn('en');
    render(<App />);
    const footer = screen.getByRole('contentinfo');
    const line = within(footer).getByRole('button', { name: `Version ${buildInfo.version}` });
    expect(buildInfo.version).toBe('1.2.3');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(line);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('About dialog', () => {
  it('names the tool with its icon and lists the website', () => {
    startIn('en');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Version 1.2.3' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByText('Internet speed test').length).toBeGreaterThan(0);
    expect(dialog.querySelector('img[src^="data:image/svg+xml"]')).not.toBeNull();
    const website = within(dialog).getByRole('link', { name: /Website/ });
    expect(website).toHaveAttribute('href', 'https://fnx.tools');
    expect(website).toHaveTextContent('fnx.tools');
  });

  it('lists the tool row with version, hash and date, then the Fenix UI row once', () => {
    startIn('en');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Version 1.2.3' }));
    openVersions();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Internet speed test');
    expect(rows[0]).toHaveTextContent('v1.2.3');
    expect(rows[0]).toHaveTextContent('Released Dec 20, 2026');
    expect(rows[0]).toHaveTextContent('Build #abc1234');
    expect(rows[1]).toHaveTextContent('Fenix UI');
    expect(rows[1]).toHaveTextContent(`v${FENIX_UI_VERSION.version}`);
    if (FENIX_UI_VERSION.parentHash) expect(rows[1]).toHaveTextContent(`Build #${FENIX_UI_VERSION.parentHash}`);
  });

  it('shows the version alone when the hash and time are missing', () => {
    startIn('en');
    render(
      <AboutTool
        open
        onOpenChange={() => {}}
        language="en"
        companyUrl="https://fnx.codes"
        info={{ version: '1.2.3', hash: null, time: null }}
      />,
    );
    openVersions();
    const row = screen.getAllByRole('listitem')[0];
    expect(row).toHaveTextContent('v1.2.3');
    expect(row).not.toHaveTextContent('Released');
    expect(row).not.toHaveTextContent('Build');
  });

  it('links to the source, the licence and the two privacy policies in a new tab', () => {
    startIn('en');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Version 1.2.3' }));
    fireEvent.click(screen.getByRole('button', { name: /Legal/ }));
    const source = screen.getByRole('link', { name: 'Source code' });
    expect(source).toHaveAttribute('href', 'https://github.com/fnx-tech/fnx-tools/tree/master/tools/speed-test');
    expect(source).toHaveAttribute('target', '_blank');
    const licence = screen.getByRole('link', { name: 'Licence (AGPL-3.0)' });
    expect(licence).toHaveAttribute('href', 'https://www.gnu.org/licenses/agpl-3.0.html');
    expect(licence).toHaveAttribute('target', '_blank');
    const mlab = screen.getByRole('link', { name: 'M-Lab privacy policy' });
    expect(mlab).toHaveAttribute('href', 'https://www.measurementlab.net/privacy/');
    expect(mlab).toHaveAttribute('target', '_blank');
    const cloudflare = screen.getByRole('link', { name: 'Cloudflare privacy policy' });
    expect(cloudflare).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/');
    expect(cloudflare).toHaveAttribute('target', '_blank');
  });

  it('shows the Arabic words on an Arabic page', () => {
    startIn('ar');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'الإصدار 1.2.3' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByText('اختبار سرعة الإنترنت').length).toBeGreaterThan(0);
    openVersions();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('تاريخ الإصدار');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('البناء #abc1234');
    fireEvent.click(screen.getByRole('button', { name: /رجوع/ }));
    fireEvent.click(screen.getByRole('button', { name: /المعلومات القانونية/ }));
    expect(screen.getByRole('link', { name: 'الشيفرة المصدرية' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'الترخيص (AGPL-3.0)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'سياسة الخصوصية لدى M-Lab' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'سياسة الخصوصية لدى Cloudflare' })).toBeInTheDocument();
  });
});
