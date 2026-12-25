export type Requirement =
  | 'mediaDevices'
  | 'audioContext'
  | 'pointerEvents'
  | 'gamepad'
  | 'vibrate'
  | 'battery'
  | 'geolocation'
  | 'deviceMotion'
  | 'deviceOrientation'
  | 'fullscreen'
  | 'wakeLock';

export type Support = 'ok' | 'missing' | 'needs-https';

interface RequirementCheck {
  /** Browsers offer it only on https or localhost; on plain http it is hidden, or present and silent (motion, location). */
  secureOnly: boolean;
  present: () => boolean;
}

const CHECKS: Record<Requirement, RequirementCheck> = {
  mediaDevices: { secureOnly: true, present: () => typeof navigator.mediaDevices?.getUserMedia === 'function' },
  audioContext: { secureOnly: false, present: () => 'AudioContext' in window },
  pointerEvents: { secureOnly: false, present: () => 'PointerEvent' in window },
  gamepad: { secureOnly: true, present: () => 'getGamepads' in navigator },
  vibrate: { secureOnly: false, present: () => 'vibrate' in navigator },
  battery: { secureOnly: true, present: () => 'getBattery' in navigator },
  geolocation: { secureOnly: true, present: () => 'geolocation' in navigator },
  deviceMotion: { secureOnly: true, present: () => 'DeviceMotionEvent' in window },
  deviceOrientation: { secureOnly: true, present: () => 'DeviceOrientationEvent' in window },
  // Not the webkit-prefixed method: the pages call only the standard one.
  fullscreen: { secureOnly: false, present: () => 'requestFullscreen' in document.documentElement },
  wakeLock: { secureOnly: true, present: () => 'wakeLock' in navigator },
};

/** Whether this browser, on this address, can do what a test needs. */
export function supportOf(requirement: Requirement): Support {
  const check = CHECKS[requirement];
  if (check.secureOnly && window.isSecureContext === false) return 'needs-https';
  return check.present() ? 'ok' : 'missing';
}
