const EARTH_RADIUS_METRES = 6371008.8;

export interface Offset {
  /** Metres east of the first fix; negative is west. */
  east: number;
  /** Metres north of the first fix; negative is south. */
  north: number;
}

/** Plain east and north offsets, flat-earth, good for the few hundred metres a fix drifts or a walk covers. */
export function offsetFrom(first: GeolocationCoordinates, to: GeolocationCoordinates): Offset {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  return {
    east: radians(to.longitude - first.longitude) * EARTH_RADIUS_METRES * Math.cos(radians(first.latitude)),
    north: radians(to.latitude - first.latitude) * EARTH_RADIUS_METRES,
  };
}

/** The largest 1, 2 or 5 times a power of ten that does not exceed `metres`. */
export function niceLength(metres: number): number {
  const power = 10 ** Math.floor(Math.log10(metres));
  for (const step of [5, 2, 1]) if (step * power <= metres) return step * power;
  return power;
}
