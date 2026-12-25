export interface BatteryReading {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

/** A computer with no battery and a laptop full on its charger report the same reading. */
export function hasNoBattery(battery: BatteryReading): boolean {
  return battery.level === 1 && battery.charging && battery.chargingTime === 0 && battery.dischargingTime === Number.POSITIVE_INFINITY;
}
