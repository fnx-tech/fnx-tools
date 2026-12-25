import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { folderWords } from '../app/language/folderWords';
import { chooseLanguage, resetLanguage } from '../app/language/languageStore';
import { formatNumber, formatPercent } from './formatNumber';
import { NumberPhrase } from './NumberPhrase';

const words = folderWords(
  { 'demo.balance': 'Left {left}%, right {right}%', 'demo.rate': '{fps} fps', 'demo.side': '{side} at {angle}' },
  { ar: { 'demo.balance': 'اليمين {right}٪، اليسار {left}٪', 'demo.rate': '{fps} إطار/ث' } },
);

afterEach(() => {
  window.localStorage.clear();
  resetLanguage();
});

describe('formatNumber', () => {
  it('shows Western digits in Arabic', () => {
    chooseLanguage('ar');
    expect(formatNumber(1234567)).toBe('1234567');
    expect(formatNumber(12.3456, { decimals: 2 })).toBe('12.35');
  });

  it('rounds to a whole number by default', () => {
    expect(formatNumber(2.6)).toBe('3');
  });

  it('keeps exactly the asked decimals', () => {
    expect(formatNumber(0.5, { decimals: 2 })).toBe('0.50');
    expect(formatNumber(51.5, { decimals: 6 })).toBe('51.500000');
  });

  it('drops trailing zeros up to the most decimals asked', () => {
    expect(formatNumber(2.5, { maxDecimals: 1 })).toBe('2.5');
    expect(formatNumber(2.04, { maxDecimals: 1 })).toBe('2');
  });

  it('shows a small negative reading that rounds to zero as 0', () => {
    expect(formatNumber(-0.04, { maxDecimals: 1 })).toBe('0');
    expect(formatNumber(-1.25, { decimals: 1 })).toBe('-1.3');
  });

  it('shows a share as a whole percent', () => {
    chooseLanguage('ar');
    expect(formatPercent(0.426)).toBe('43%');
    expect(formatPercent(1)).toBe('100%');
  });
});

describe('NumberPhrase', () => {
  it('keeps only the number left to right', () => {
    const { container } = render(<NumberPhrase words={words} wordKey="demo.rate" values={{ fps: 29.97 }} />);
    expect(container.textContent).toBe('30 fps');
    const numbers = container.querySelectorAll('bdi[dir="ltr"]');
    expect([...numbers].map((node) => node.textContent)).toEqual(['30']);
  });

  it('puts each number where the Arabic phrase puts it, in Western digits', () => {
    chooseLanguage('ar');
    const { container } = render(<NumberPhrase words={words} wordKey="demo.balance" values={{ left: 40, right: '60.5' }} />);
    expect(container.textContent).toBe('اليمين 60.5٪، اليسار 40٪');
    const numbers = container.querySelectorAll('bdi[dir="ltr"]');
    expect([...numbers].map((node) => node.textContent)).toEqual(['60.5', '40']);
  });

  it('puts plain words in without keeping them left to right', () => {
    const { container } = render(<NumberPhrase words={words} wordKey="demo.side" values={{ angle: '90°' }} plain={{ side: 'Portrait' }} />);
    expect(container.textContent).toBe('Portrait at 90°');
    expect([...container.querySelectorAll('bdi')].map((node) => node.textContent)).toEqual(['90°']);
  });
});
