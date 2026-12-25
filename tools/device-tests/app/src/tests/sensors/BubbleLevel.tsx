export interface BubbleLevelProps {
  /** Front-to-back tilt in degrees; null before the first reading. */
  beta: number | null;
  /** Left-to-right tilt in degrees; null before the first reading. */
  gamma: number | null;
  label: string;
}

const SIZE = 160;
const BUBBLE = 14;
/** The tilt that puts the bubble at the rim. */
const FULL_TILT = 45;

function offset(degrees: number | null): number {
  if (degrees === null) return 0;
  const clamped = Math.max(-FULL_TILT, Math.min(FULL_TILT, degrees));
  return (clamped / FULL_TILT) * (SIZE / 2 - BUBBLE - 2);
}

/** A round spirit level: the bubble moves to the raised side, and is centred when the device lies flat. */
export function BubbleLevel({ beta, gamma, label }: BubbleLevelProps) {
  const centre = SIZE / 2;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-40 shrink-0">
      <circle cx={centre} cy={centre} r={centre - 1} className="fill-surface-inset stroke-border" strokeWidth={2} />
      <circle cx={centre} cy={centre} r={BUBBLE + 4} className="fill-none stroke-border" strokeWidth={1} />
      <circle cx={centre - offset(gamma)} cy={centre - offset(beta)} r={BUBBLE} className="fill-primary" />
    </svg>
  );
}
