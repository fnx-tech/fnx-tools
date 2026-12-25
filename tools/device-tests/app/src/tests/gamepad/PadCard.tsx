import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Separator } from '@fenix/ui';
import { RawReadings } from './RawReadings';
import { StandardPadDrawing } from './StandardPadDrawing';
import { StickDrawing } from './StickDrawing';
import type { PadSnapshot } from './useGamepads';
import { gamepadWords } from './words';

export interface PadCardProps {
  pad: PadSnapshot;
  /** Draws the vibration button as the page's one primary button. */
  primary: boolean;
  onVibrate: (actuator: GamepadHapticActuator) => void;
}

/** One connected controller: its name and layout, then the drawing or the raw readings, and the vibration test. */
export function PadCard({ pad, primary, onVibrate }: PadCardProps) {
  const { actuator } = pad;
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          {pad.name}
        </CardTitle>
        <CardDescription>{gamepadWords(pad.standard ? 'gamepad.standard' : 'gamepad.not-standard')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {pad.standard ? (
          <>
            <StandardPadDrawing buttons={pad.buttons} />
            <div dir="ltr" className="flex flex-wrap justify-center gap-8">
              <StickDrawing nameKey="gamepad.stick.left" x={pad.axes[0] ?? 0} y={pad.axes[1] ?? 0} />
              <StickDrawing nameKey="gamepad.stick.right" x={pad.axes[2] ?? 0} y={pad.axes[3] ?? 0} />
            </div>
          </>
        ) : (
          <RawReadings pad={pad} />
        )}
        {actuator && (
          <>
            <Separator />
            <div>
              <Button type="button" variant={primary ? 'default' : 'outline'} onClick={() => onVibrate(actuator)}>
                {gamepadWords('gamepad.vibrate')}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
