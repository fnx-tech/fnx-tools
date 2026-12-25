import { Button, FieldLabel, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Stack } from '@fenix/ui';
import { Play } from 'lucide-react';
import { appWords } from '../app/language/appWords';
import { useLanguage } from '../app/language/useLanguage';
import { COUNTRIES, countryName } from '../speed/countries';

const COUNTRY_ID = 'speed-more-country';

export interface MoreLocationProps {
  country: string;
  onCountryChange: (code: string) => void;
  onRun: () => void;
  /** True while any test runs: M-Lab's server finder takes one test at a time. */
  disabled: boolean;
}

/** Under the results: one more country for the far test, and the button that runs it. */
export function MoreLocation({ country, onCountryChange, onRun, disabled }: MoreLocationProps) {
  const { language, direction } = useLanguage();
  return (
    <Stack gap="sm">
      <FieldLabel htmlFor={COUNTRY_ID} weight="semibold">
        {appWords('more.title')}
      </FieldLabel>
      <div className="flex gap-3">
        <Select value={country} onValueChange={onCountryChange} disabled={disabled} dir={direction}>
          <SelectTrigger id={COUNTRY_ID} size="xl" className="min-w-0 flex-1 sm:w-52 sm:flex-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COUNTRIES.map((entry) => (
              <SelectItem key={entry.code} value={entry.code}>
                {countryName(entry.code, language)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" size="xl" touch icon={Play} onClick={onRun} disabled={disabled}>
          {appWords('more.run')}
        </Button>
      </div>
    </Stack>
  );
}
