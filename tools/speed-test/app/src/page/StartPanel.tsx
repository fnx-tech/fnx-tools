import { Button, Field, FieldLabel, Row, Stack, Switch, Text } from '@fenix/ui';
import { Play, RotateCcw } from 'lucide-react';
import { appWords } from '../app/language/appWords';
import { PolicyLinks } from './PolicyLinks';

const SKIP_ID = 'speed-skip-abroad';

export interface NearbyOnlySwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/** The quiet choice beside every start: run the nearby test alone, so nothing goes to M-Lab. */
export function NearbyOnlySwitch({ checked, onCheckedChange }: NearbyOnlySwitchProps) {
  return (
    <Field orientation="horizontal" className="w-auto">
      <FieldLabel htmlFor={SKIP_ID} size="sm" weight="medium" tone="muted" className="whitespace-nowrap">
        {appWords('start.skip')}
      </FieldLabel>
      <Switch id={SKIP_ID} checked={checked} onCheckedChange={onCheckedChange} />
    </Field>
  );
}

export interface StartPanelProps {
  skipAbroad: boolean;
  onSkipAbroadChange: (skip: boolean) => void;
  onStart: () => void;
}

/**
 * Before the first run, the whole card: one large round Start test in the middle, the notice the visitor agrees to by
 * pressing it right under it, then the quiet Nearby only switch.
 */
export function StartPanel({ skipAbroad, onSkipAbroadChange, onStart }: StartPanelProps) {
  return (
    <Stack gap="lg" className="items-center py-2 sm:py-6">
      {/* The button takes this box's height (`stretch`) and its pill corners make the square a circle. */}
      <div className="flex size-44 sm:size-52">
        <Button type="button" size="2xl" shape="pill" stretch onClick={onStart} className="flex-1">
          <Stack gap="sm" className="items-center">
            <Play aria-hidden="true" />
            <Text size="2xl" weight="semibold" fluid={false}>
              {appWords('start.start')}
            </Text>
          </Stack>
        </Button>
      </div>
      <div role="note" className="flex max-w-md flex-col items-center gap-1 text-center">
        <Text as="p" size="sm" tone="muted">
          {appWords('start.notice')}
        </Text>
        <PolicyLinks short />
      </div>
      <NearbyOnlySwitch checked={skipAbroad} onCheckedChange={onSkipAbroadChange} />
    </Stack>
  );
}

export interface AgainRowProps extends NearbyOnlySwitchProps {
  onStart: () => void;
}

/** After a run: Test again, which runs the default test anew, with the Nearby only switch beside it. */
export function AgainRow({ checked, onCheckedChange, onStart }: AgainRowProps) {
  return (
    <Row gap="lg" className="justify-between gap-y-3">
      <Button type="button" size="xl" touch variant="outline" icon={RotateCcw} onClick={onStart}>
        {appWords('start.again')}
      </Button>
      <NearbyOnlySwitch checked={checked} onCheckedChange={onCheckedChange} />
    </Row>
  );
}
