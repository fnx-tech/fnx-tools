/**
 * The dial's marks in Mbps, the same angle apart: a mark every half decade, so a 2 Mbps line and a 900 Mbps line both
 * move the dial well clear of its ends.
 */
export const GAUGE_MARKS: readonly number[] = [0, 1, 5, 10, 50, 100, 500, 1000];

/** Where `mbps` sits on the dial: 0 at the first mark, 1 at the last, straight between two marks; past the last mark it stays at 1. */
export function dialPosition(mbps: number): number {
  const last = GAUGE_MARKS.length - 1;
  if (!(mbps > 0)) return 0;
  for (let index = 1; index <= last; index++) {
    const low = GAUGE_MARKS[index - 1] ?? 0;
    const high = GAUGE_MARKS[index] ?? low;
    if (mbps <= high) return (index - 1 + (mbps - low) / (high - low)) / last;
  }
  return 1;
}
