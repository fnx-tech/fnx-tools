import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryName, DEFAULT_COUNTRY } from './countries';

describe('countries', () => {
  it('has Germany first and the default, and the browser names every country in both languages', () => {
    expect(COUNTRIES[0]?.code).toBe('DE');
    expect(DEFAULT_COUNTRY).toBe('DE');
    for (const country of COUNTRIES) {
      expect(countryName(country.code, 'en')).not.toBe(country.code);
      expect(countryName(country.code, 'ar')).toMatch(/\p{Script=Arabic}/u);
    }
  });

  it('has each code once, two upper-case letters', () => {
    const codes = COUNTRIES.map((country) => country.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
  });

  it('names a country in the page language and falls back to the code', () => {
    expect(countryName('NL', 'en')).toBe('Netherlands');
    expect(countryName('NL', 'ar')).toBe('هولندا');
    expect(countryName('RO', 'en')).toBe('Romania');
    expect(countryName('XX', 'en')).toBe('XX');
    expect(countryName('not a code', 'en')).toBe('not a code');
  });
});
