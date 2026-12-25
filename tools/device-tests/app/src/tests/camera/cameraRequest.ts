export type Resolution = 'default' | '720p' | '1080p' | 'highest';
export type Facing = 'user' | 'environment';

export const RESOLUTIONS: readonly Resolution[] = ['default', '720p', '1080p', 'highest'];

/** What to ask the camera for; `deviceId` and `facing` both null asks for the system's default camera. */
export interface CameraRequest {
  deviceId: string | null;
  /** Wins over `deviceId`: a phone picks its front or back camera by facing, not by id. */
  facing: Facing | null;
  resolution: Resolution;
}

export type CameraFailure = 'refused' | 'none' | 'busy' | 'failed';

// `ideal` sizes far above any camera make the browser give its largest.
const SIZES: Record<Resolution, MediaTrackConstraints> = {
  default: {},
  '720p': { width: { ideal: 1280 }, height: { ideal: 720 } },
  '1080p': { width: { ideal: 1920 }, height: { ideal: 1080 } },
  highest: { width: { ideal: 7680 }, height: { ideal: 4320 } },
};

export function constraintsOf(request: CameraRequest): MediaStreamConstraints {
  const video: MediaTrackConstraints = { ...SIZES[request.resolution] };
  if (request.facing !== null) video.facingMode = { ideal: request.facing };
  else if (request.deviceId !== null) video.deviceId = { exact: request.deviceId };
  return { video, audio: false };
}

/** Sorts a `getUserMedia` rejection into the message the visitor sees. */
export function failureOf(error: unknown): CameraFailure {
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'refused';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  if (name === 'NotReadableError') return 'busy';
  return 'failed';
}
