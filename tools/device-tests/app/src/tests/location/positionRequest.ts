/** The request for one position; the page and the automatic check both ask this way. */
export function requestOptions(highAccuracy: boolean): PositionOptions {
  return { enableHighAccuracy: highAccuracy, timeout: 15000, maximumAge: 0 };
}

export const OPTIONS: PositionOptions = requestOptions(true);

export type Failure = 'refused' | 'unavailable' | 'timeout';

// GeolocationPositionError codes: 1 refused, 3 timed out, anything else (2) no position.
export function failureOf(error: GeolocationPositionError): Failure {
  if (error.code === 1) return 'refused';
  if (error.code === 3) return 'timeout';
  return 'unavailable';
}

export type SourceGuess = 'satellite' | 'wifi-or-towers' | 'network-address';

const SATELLITE_BELOW_METRES = 30;
const TOWERS_UP_TO_METRES = 1000;

/** A guess from the accuracy radius alone; the browser never says where a position came from. */
export function sourceGuess(accuracyMetres: number): SourceGuess {
  if (accuracyMetres < SATELLITE_BELOW_METRES) return 'satellite';
  if (accuracyMetres <= TOWERS_UP_TO_METRES) return 'wifi-or-towers';
  return 'network-address';
}
