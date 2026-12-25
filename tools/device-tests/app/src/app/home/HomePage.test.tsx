import { render, screen } from '@testing-library/react';
import { Activity } from 'lucide-react';
import { lazy } from 'react';
import { describe, expect, it } from 'vitest';
import { folderWords } from '../language/folderWords';
import type { TestDefinition } from '../registry/testDefinition';
import { HomePage } from './HomePage';

const words = folderWords({ 'fake.title': 'Fake test', 'fake.summary': 'Checks nothing.' }, {});

const fake: TestDefinition = {
  id: 'fake-test',
  order: 1,
  icon: Activity,
  titleKey: 'fake.title',
  summaryKey: 'fake.summary',
  words,
  Page: lazy(() => Promise.resolve({ default: () => null })),
};

describe('HomePage', () => {
  it('shows a card per test with its summary and a link to it', () => {
    render(<HomePage tests={[fake]} />);
    expect(screen.getByText('Checks nothing.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Fake test/ })).toHaveAttribute('href', '/device-tests/fake-test');
  });

  it('draws the card on the link itself', () => {
    render(<HomePage tests={[fake]} />);
    const link = screen.getByRole('link', { name: /^Fake test/ });
    expect(link).toHaveAttribute('data-slot', 'card');
    expect(link).toHaveTextContent('Fake test');
    expect(link).toHaveTextContent('Checks nothing.');
  });

  it('gives the device check card a whole row', () => {
    render(
      <HomePage
        tests={[
          { ...fake, id: 'device-check' },
          { ...fake, id: 'other', titleKey: 'fake.summary' },
        ]}
      />,
    );
    const check = screen.getByRole('link', { name: /^Fake test/ });
    const other = screen.getByRole('link', { name: /^Checks nothing\./ });
    expect(check).toHaveClass('col-span-full');
    expect(other).not.toHaveClass('col-span-full');
  });

  it('marks only the device check card with the primary edge', () => {
    render(
      <HomePage
        tests={[
          { ...fake, id: 'device-check' },
          { ...fake, id: 'other', titleKey: 'fake.summary' },
        ]}
      />,
    );
    const check = screen.getByRole('link', { name: /^Fake test/ });
    const other = screen.getByRole('link', { name: /^Checks nothing\./ });
    expect(check).toHaveAttribute('data-edge');
    expect(other).not.toHaveAttribute('data-edge');
  });
});
