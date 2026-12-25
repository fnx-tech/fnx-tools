import type { TrailPoint } from './useMouseTest';

export interface PointerTrailProps {
  points: readonly TrailPoint[];
}

/** The pointer's recent path over the test area, to show jumps and drift. */
export function PointerTrail({ points }: PointerTrailProps) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      <polyline
        points={points.map((point) => `${point.x},${point.y}`).join(' ')}
        className="fill-none stroke-primary"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
