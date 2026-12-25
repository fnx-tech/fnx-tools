import { useEffect, useState } from 'react';

export interface PadButton {
  pressed: boolean;
  value: number;
}

/** A copy of one controller's state at one frame; the browser's own object may be stale or reused. */
export interface PadSnapshot {
  index: number;
  name: string;
  standard: boolean;
  buttons: PadButton[];
  axes: number[];
  /** Null when the controller or the browser offers no vibration, or no `playEffect` to start it. */
  actuator: GamepadHapticActuator | null;
}

function snapshotOf(pad: Gamepad): PadSnapshot {
  return {
    index: pad.index,
    name: pad.id,
    standard: pad.mapping === 'standard',
    buttons: pad.buttons.map((button) => ({ pressed: button.pressed, value: button.value })),
    axes: [...pad.axes],
    actuator: typeof pad.vibrationActuator?.playEffect === 'function' ? pad.vibrationActuator : null,
  };
}

function sameReadings(a: PadSnapshot[], b: PadSnapshot[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((pad, at) => {
    const other = b[at];
    if (!other) return false;
    return (
      pad.index === other.index &&
      pad.name === other.name &&
      pad.standard === other.standard &&
      // Presence only: a browser may hand out a new actuator object on every read, which would re-render every frame.
      (pad.actuator === null) === (other.actuator === null) &&
      pad.axes.length === other.axes.length &&
      pad.axes.every((axis, axisAt) => axis === other.axes[axisAt]) &&
      pad.buttons.length === other.buttons.length &&
      pad.buttons.every(
        (button, buttonAt) => button.pressed === other.buttons[buttonAt]?.pressed && button.value === other.buttons[buttonAt]?.value,
      )
    );
  });
}

export interface GamepadReadings {
  pads: PadSnapshot[];
  /** True once the browser refused to list controllers; the page then has nothing to show. */
  failed: boolean;
}

/**
 * The connected controllers, read every animation frame while the tab is visible. A controller reported disconnected
 * is dropped at once, even while the browser still lists it, until it connects again.
 */
export function useGamepads(enabled: boolean): GamepadReadings {
  const [pads, setPads] = useState<PadSnapshot[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const gone = new Set<number>();
    let frame: number | null = null;
    let broken = false;

    const stop = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const read = () => {
      let listed: readonly (Gamepad | null)[];
      try {
        listed = navigator.getGamepads();
      } catch {
        // A permissions policy can forbid the read after the page has loaded.
        broken = true;
        stop();
        setFailed(true);
        return;
      }
      const next: PadSnapshot[] = [];
      listed.forEach((pad, at) => {
        if (pad === null) {
          gone.delete(at);
          return;
        }
        if (pad.connected && !gone.has(pad.index)) next.push(snapshotOf(pad));
      });
      setPads((current) => (sameReadings(current, next) ? current : next));
    };
    const loop = () => {
      read();
      if (!broken) frame = requestAnimationFrame(loop);
    };
    const start = () => {
      if (frame === null && !broken) frame = requestAnimationFrame(loop);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };
    const handleConnected = (event: Event) => {
      gone.delete((event as GamepadEvent).gamepad.index);
      read();
    };
    const handleDisconnected = (event: Event) => {
      gone.add((event as GamepadEvent).gamepad.index);
      read();
    };

    window.addEventListener('gamepadconnected', handleConnected);
    window.addEventListener('gamepaddisconnected', handleDisconnected);
    document.addEventListener('visibilitychange', handleVisibility);
    if (document.visibilityState !== 'hidden') start();
    return () => {
      stop();
      window.removeEventListener('gamepadconnected', handleConnected);
      window.removeEventListener('gamepaddisconnected', handleDisconnected);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);

  return { pads, failed };
}
