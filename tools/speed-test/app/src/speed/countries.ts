export interface Country {
  /** ISO 3166-1 alpha-2 code, upper case; the value M-Lab's server finder takes. */
  code: string;
}

/** The countries offered for the test abroad, Germany first and the default. Only countries M-Lab's server finder answers with a server belong here. */
export const COUNTRIES: readonly Country[] = [
  { code: 'DE' },
  { code: 'NL' },
  { code: 'FR' },
  { code: 'GB' },
  { code: 'IT' },
  { code: 'SE' },
  { code: 'ES' },
  { code: 'US' },
  { code: 'CA' },
  { code: 'BR' },
  { code: 'IN' },
  { code: 'SG' },
  { code: 'JP' },
  { code: 'AU' },
  { code: 'ZA' },
];

export const DEFAULT_COUNTRY: string = COUNTRIES[0]?.code ?? 'DE';

/** The country's name in `language`, from the browser's region names; the code itself where the browser has no name for it. */
export function countryName(code: string, language: string): string {
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
