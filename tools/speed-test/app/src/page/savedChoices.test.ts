import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COUNTRY } from '../speed/countries';
import { CHOICES_STORAGE_KEY, loadChoices, saveChoices } from './savedChoices';

beforeEach(() => window.localStorage.clear());

describe('savedChoices', () => {
  it('gives Germany and no skip when nothing is saved', () => {
    expect(loadChoices()).toEqual({ country: DEFAULT_COUNTRY, skipAbroad: false });
  });

  it('gives back what was saved', () => {
    saveChoices({ country: 'JP', skipAbroad: true });
    expect(loadChoices()).toEqual({ country: 'JP', skipAbroad: true });
  });

  it('falls back to the default for a country that is no longer offered', () => {
    window.localStorage.setItem(CHOICES_STORAGE_KEY, JSON.stringify({ country: 'XX', skipAbroad: true }));
    expect(loadChoices()).toEqual({ country: DEFAULT_COUNTRY, skipAbroad: true });
  });

  it('falls back to the defaults for text that is not JSON', () => {
    window.localStorage.setItem(CHOICES_STORAGE_KEY, '{nope');
    expect(loadChoices()).toEqual({ country: DEFAULT_COUNTRY, skipAbroad: false });
  });
});
