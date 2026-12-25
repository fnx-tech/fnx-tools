/** Generic Sensor API constructors this page reads where the browser has them. */
export type ExtraSensorId = 'AmbientLightSensor' | 'Magnetometer';

/** The sensor's numbers in display order (lux, or x, y, z in microtesla). */
export type ExtraReading = number[];

interface GenericSensor extends EventTarget {
  start: () => void;
  stop: () => void;
  illuminance?: number;
  x?: number;
  y?: number;
  z?: number;
}

type SensorConstructor = new () => GenericSensor;

const READ: Record<ExtraSensorId, (sensor: GenericSensor) => ExtraReading> = {
  AmbientLightSensor: (sensor) => [sensor.illuminance ?? Number.NaN],
  Magnetometer: (sensor) => [sensor.x ?? Number.NaN, sensor.y ?? Number.NaN, sensor.z ?? Number.NaN],
};

/** Starts every extra sensor the browser has and returns a function that stops them; one that throws is skipped. */
export function startExtraSensors(onReading: (id: ExtraSensorId, reading: ExtraReading) => void): () => void {
  const started: GenericSensor[] = [];
  for (const id of Object.keys(READ) as ExtraSensorId[]) {
    // The Generic Sensor API is not in the DOM types, and only some browsers have it.
    const Sensor = (window as unknown as Record<string, SensorConstructor | undefined>)[id];
    if (typeof Sensor !== 'function') continue;
    try {
      const sensor = new Sensor();
      sensor.addEventListener('reading', () => onReading(id, READ[id](sensor)));
      // A refused permission or absent hardware arrives as an `error` event; the line keeps its empty value.
      sensor.addEventListener('error', () => sensor.stop());
      sensor.start();
      started.push(sensor);
    } catch {
      // Blocked by a permissions policy: the line stays empty.
    }
  }
  return () => {
    for (const sensor of started) sensor.stop();
  };
}
