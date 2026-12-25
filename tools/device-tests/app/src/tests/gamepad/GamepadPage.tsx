import { Card, CardContent, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Stack } from '@fenix/ui';
import { useRef } from 'react';
import { NotSupportedPanel, supportOf, usePageCleanup } from '../../shared';
import { definition } from './definition';
import { PadCard } from './PadCard';
import { useGamepads } from './useGamepads';
import { gamepadWords as w } from './words';

const VIBRATION = { duration: 1000, startDelay: 0, strongMagnitude: 1, weakMagnitude: 1 };

/** The game controller test: needs no permission, so it reads controllers as soon as the page opens. */
export function GamepadPage() {
  const support = supportOf('gamepad');
  const { pads, failed } = useGamepads(support === 'ok');
  const vibrating = useRef(new Set<GamepadHapticActuator>());

  usePageCleanup(() => {
    for (const actuator of vibrating.current) actuator.reset().catch(() => undefined);
    vibrating.current.clear();
  });

  if (support !== 'ok' || failed) {
    return <NotSupportedPanel icon={definition.icon} what={w('gamepad.what-missing')} reason={support === 'ok' ? 'missing' : support} />;
  }

  const vibrate = (actuator: GamepadHapticActuator) => {
    vibrating.current.add(actuator);
    actuator.playEffect('dual-rumble', VIBRATION).catch(() => undefined);
  };

  const Mark = definition.icon;
  // One default-variant button at a time: the first controller that can vibrate carries it.
  const primaryIndex = pads.find((pad) => pad.actuator)?.index;

  return (
    <Stack gap="md">
      {pads.length === 0 ? (
        <Card>
          <CardContent>
            <Empty kind="custom" bordered={false}>
              <EmptyHeader>
                <EmptyMedia variant="icon" className="size-16">
                  <Mark aria-hidden="true" className="size-8 text-primary-text" />
                </EmptyMedia>
                <EmptyTitle>{w('gamepad.press-any')}</EmptyTitle>
                <EmptyDescription>{w('gamepad.press-any-hint')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        pads.map((pad) => <PadCard key={pad.index} pad={pad} primary={pad.index === primaryIndex} onVibrate={vibrate} />)
      )}
    </Stack>
  );
}
