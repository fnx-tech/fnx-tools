import { Text } from '@fenix/ui';
import { formatNumber, NumberPhrase } from '../../shared';
import type { LastKey } from './useKeyboardTest';
import { keyboardWords } from './words';

export interface KeyReadoutProps {
  last: LastKey | null;
  pressedCount: number;
}

const LOCATIONS = ['standard', 'left', 'right', 'numpad'];

function keyText(key: string): string {
  return key === ' ' ? keyboardWords('keyboard.readout.space') : key;
}

/** The last key's `key`, `code`, `location` and repeat, read out as the visitor presses. */
export function KeyReadout({ last, pressedCount }: KeyReadoutProps) {
  const location = last === null ? undefined : LOCATIONS[last.location];
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <Text as="p">
        <NumberPhrase words={keyboardWords} wordKey="keyboard.pressed-count" values={{ count: pressedCount }} />
      </Text>
      {last === null ? (
        <Text as="p" tone="muted">
          {keyboardWords('keyboard.readout.empty')}
        </Text>
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
          <div>
            <Text as="dt" variant="label">
              {keyboardWords('keyboard.readout.key')}
            </Text>
            <Text as="dd" dir="auto">
              <span data-testid="keyboard-last-key">{keyText(last.key)}</span>
            </Text>
          </div>
          <div>
            <Text as="dt" variant="label">
              {keyboardWords('keyboard.readout.code')}
            </Text>
            <Text as="dd" font="mono" dir="ltr">
              <span data-testid="keyboard-last-code">{last.code}</span>
            </Text>
          </div>
          <div>
            <Text as="dt" variant="label">
              {keyboardWords('keyboard.readout.location')}
            </Text>
            <Text as="dd">
              <span dir="ltr">{formatNumber(last.location)}</span>{' '}
              {location === undefined ? null : keyboardWords(`keyboard.location.${location}`)}
            </Text>
          </div>
          <div>
            <Text as="dt" variant="label">
              {keyboardWords('keyboard.readout.repeat')}
            </Text>
            <Text as="dd">
              <span data-testid="keyboard-last-repeat">{keyboardWords(last.repeat ? 'keyboard.yes' : 'keyboard.no')}</span>
            </Text>
          </div>
        </dl>
      )}
    </div>
  );
}
