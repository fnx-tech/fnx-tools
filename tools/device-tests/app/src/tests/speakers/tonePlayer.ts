export type Channel = 'left' | 'right' | 'both';

/** Physical channel to `StereoPannerNode.pan`; never mirrored by the page direction. */
const PAN: Record<Channel, number> = { left: -1, right: 1, both: 0 };

export const SWEEP_FROM_HZ = 20;
export const SWEEP_TO_HZ = 20000;
export const SWEEP_SECONDS = 10;
export const SWEEP_FADE_SECONDS = 0.03;
export const FADE_OUT_SECONDS = 0.04;
export const HUM_FADE_SECONDS = 0.05;
export const HUM_LOW_HZ = 150;
export const HUM_HIGH_HZ = 300;
const HUM_HIGH_LEVEL = 0.3;
// The two sines peak at 1 + 0.3 together; scaled so they never pass full scale.
const HUM_LEVEL = 1 / (1 + HUM_HIGH_LEVEL);
const READOUT_MS = 100;

/** C5, E5 and G5, played one after another. */
export const CHIME_NOTES_HZ = [523.25, 659.25, 783.99] as const;
export const CHIME_NOTE_GAP_SECONDS = 0.28;
export const CHIME_PERIOD_SECONDS = 1.6;
const CHIME_ATTACK_SECONDS = 0.01;
const CHIME_DECAY_SECONDS = 0.6;
const CHIME_OCTAVE_LEVEL = 0.2;
// With the octave on top a note peaks at 0.9; the tail of the note before adds under 0.02, so overlapping notes stay under full scale.
const CHIME_PEAK = 0.75;
const CHIME_FLOOR = 0.0001;
// Start a little after now so the first attack is not cut off by the time the call takes.
const CHIME_LEAD_SECONDS = 0.05;
const CHIME_AHEAD_SECONDS = 3.5;
const CHIME_REFILL_MS = 500;

// Chrome and Edge have it; the DOM types do not list it yet.
type SinkContext = AudioContext & { setSinkId?: (sinkId: string) => Promise<void> };

/** Whether this browser lets a page send Web Audio to a chosen output device. */
export function canChooseOutput(): boolean {
  return typeof AudioContext !== 'undefined' && typeof (AudioContext.prototype as SinkContext).setSinkId === 'function';
}

/** The frequency an exponential sweep has reached after `seconds`. */
export function sweepFrequencyAt(seconds: number): number {
  const progress = Math.min(Math.max(seconds / SWEEP_SECONDS, 0), 1);
  return SWEEP_FROM_HZ * (SWEEP_TO_HZ / SWEEP_FROM_HZ) ** progress;
}

/** Oscillators that start and end together, with the nodes only they use. `startsAt` is on the context clock. */
interface Group {
  sources: OscillatorNode[];
  nodes: AudioNode[];
  startsAt: number;
}

/**
 * Plays one sound at a time. The audio context is made on the first sound, so opening the page asks for nothing.
 * Every source runs through the sound's fade, then volume, then a left and a right gain for the balance, then the output.
 */
export class TonePlayer {
  private context: SinkContext | null = null;
  private volume: GainNode | null = null;
  private left: GainNode | null = null;
  private right: GainNode | null = null;
  private groups: Group[] = [];
  private shared: AudioNode[] = [];
  private fade: GainNode | null = null;
  private readout: ReturnType<typeof setInterval> | null = null;
  private refill: ReturnType<typeof setInterval> | null = null;
  private volumeLevel = 0.3;
  private balanceLevel = 0;
  private sinkId = '';

  /** 0 to 1. */
  setVolume(level: number): void {
    this.volumeLevel = level;
    if (this.volume) this.volume.gain.value = level;
  }

  /** -1 is left only, 1 right only, 0 both at full. */
  setBalance(balance: number): void {
    this.balanceLevel = balance;
    this.applyBalance();
  }

  /** `null` or the browser's `default` id plays on the system's current output. */
  setOutput(deviceId: string | null): void {
    this.sinkId = deviceId === null || deviceId === 'default' ? '' : deviceId;
    this.context?.setSinkId?.(this.sinkId).catch(() => {});
  }

  /** A three-note chime that repeats until `stop`, on one side or both. */
  tone(channel: Channel): void {
    const context = this.start();
    const fade = this.makeFade(context);
    const panner = context.createStereoPanner();
    panner.pan.value = PAN[channel];
    panner.connect(fade);
    this.shared.push(panner);
    let next = context.currentTime + CHIME_LEAD_SECONDS;
    const fill = () => {
      while (next < context.currentTime + CHIME_AHEAD_SECONDS) {
        for (const [index, hz] of CHIME_NOTES_HZ.entries()) this.note(context, panner, hz, next + index * CHIME_NOTE_GAP_SECONDS);
        next += CHIME_PERIOD_SECONDS;
      }
    };
    fill();
    this.refill = setInterval(fill, CHIME_REFILL_MS);
  }

  /**
   * A pure sine on purpose: it shows how low and how high the speakers reach.
   * Calls `onFrequency` about ten times a second and `onEnd` when the sweep reaches the top by itself.
   */
  sweep(onFrequency: (hz: number) => void, onEnd: () => void): void {
    const context = this.start();
    const begin = context.currentTime;
    const fade = this.makeFade(context);
    fade.gain.setValueAtTime(0, begin);
    fade.gain.linearRampToValueAtTime(1, begin + SWEEP_FADE_SECONDS);
    fade.gain.setValueAtTime(1, begin + SWEEP_SECONDS - SWEEP_FADE_SECONDS);
    fade.gain.linearRampToValueAtTime(0, begin + SWEEP_SECONDS);
    const oscillator = context.createOscillator();
    const panner = context.createStereoPanner();
    panner.pan.value = 0;
    oscillator.frequency.setValueAtTime(SWEEP_FROM_HZ, begin);
    oscillator.frequency.exponentialRampToValueAtTime(SWEEP_TO_HZ, begin + SWEEP_SECONDS);
    oscillator.connect(panner).connect(fade);
    const group: Group = { sources: [oscillator], nodes: [panner], startsAt: begin };
    oscillator.onended = () => {
      this.release(group);
      this.stop();
      onEnd();
    };
    this.groups.push(group);
    onFrequency(SWEEP_FROM_HZ);
    this.readout = setInterval(() => onFrequency(sweepFrequencyAt(context.currentTime - begin)), READOUT_MS);
    oscillator.start(begin);
    oscillator.stop(begin + SWEEP_SECONDS);
  }

  /**
   * The same hum on both channels; `inverted` turns the right one upside down (gain -1).
   * Steady and low, not the chime: the hollow, placeless effect of the inverted side is only heard on a continuous low sound.
   */
  phase(inverted: boolean): void {
    const context = this.start();
    const begin = context.currentTime;
    const fade = this.makeFade(context);
    fade.gain.setValueAtTime(0, begin);
    fade.gain.linearRampToValueAtTime(1, begin + HUM_FADE_SECONDS);
    const low = context.createOscillator();
    low.frequency.value = HUM_LOW_HZ;
    const high = context.createOscillator();
    high.frequency.value = HUM_HIGH_HZ;
    const highLevel = context.createGain();
    highLevel.gain.value = HUM_HIGH_LEVEL;
    const mix = context.createGain();
    mix.gain.value = HUM_LEVEL;
    const leftSide = context.createGain();
    const rightSide = context.createGain();
    rightSide.gain.value = inverted ? -1 : 1;
    const merger = context.createChannelMerger(2);
    low.connect(mix);
    high.connect(highLevel).connect(mix);
    mix.connect(leftSide);
    mix.connect(rightSide);
    leftSide.connect(merger, 0, 0);
    rightSide.connect(merger, 0, 1);
    merger.connect(fade);
    this.groups.push({ sources: [low, high], nodes: [highLevel, mix, leftSide, rightSide, merger], startsAt: begin });
    low.start(begin);
    high.start(begin);
  }

  /**
   * Silences the sound at once as far as the page is concerned; what already plays fades out over a few milliseconds,
   * and what is only scheduled is cancelled and disconnected now.
   */
  stop(): void {
    if (this.readout !== null) clearInterval(this.readout);
    if (this.refill !== null) clearInterval(this.refill);
    this.readout = null;
    this.refill = null;
    const { groups, shared, fade } = this;
    this.groups = [];
    this.shared = [];
    this.fade = null;
    const now = this.context?.currentTime ?? 0;
    const playing = fade ? groups.filter((group) => group.startsAt <= now) : [];
    for (const group of groups) {
      if (!playing.includes(group)) this.release(group);
    }
    if (!fade || playing.length === 0) {
      for (const node of shared) node.disconnect();
      return;
    }
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(fade.gain.value, now);
    fade.gain.linearRampToValueAtTime(0, now + FADE_OUT_SECONDS);
    let open = playing.reduce((count, group) => count + group.sources.length, 0);
    for (const group of playing) {
      for (const source of group.sources) {
        const end = () => {
          source.onended = null;
          source.disconnect();
          for (const node of group.nodes) node.disconnect();
          open -= 1;
          if (open === 0) for (const node of shared) node.disconnect();
        };
        source.onended = end;
        try {
          source.stop(now + FADE_OUT_SECONDS);
        } catch {
          // A source that never started throws; it is silent either way.
          end();
        }
      }
    }
  }

  /** Stops and releases the audio device; the next sound makes a new context. */
  close(): void {
    this.stop();
    this.context?.close().catch(() => {});
    this.context = null;
    this.volume = null;
    this.left = null;
    this.right = null;
  }

  private start(): SinkContext {
    this.stop();
    if (this.context) return this.wake(this.context);
    const context: SinkContext = new AudioContext();
    if (this.sinkId !== '') context.setSinkId?.(this.sinkId).catch(() => {});
    const volume = context.createGain();
    volume.gain.value = this.volumeLevel;
    // Explicit stereo, so a mono source reaches both sides of the splitter instead of the left only.
    volume.channelCount = 2;
    volume.channelCountMode = 'explicit';
    volume.channelInterpretation = 'speakers';
    const splitter = context.createChannelSplitter(2);
    const left = context.createGain();
    const right = context.createGain();
    const merger = context.createChannelMerger(2);
    volume.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(context.destination);
    this.context = context;
    this.volume = volume;
    this.left = left;
    this.right = right;
    this.applyBalance();
    return this.wake(context);
  }

  /** A context made or left outside a tap can be suspended or interrupted, which would play nothing while the buttons say playing. */
  private wake(context: SinkContext): SinkContext {
    context.resume().catch(() => {});
    return context;
  }

  private input(): GainNode {
    if (!this.volume) throw new Error('TonePlayer: no context');
    return this.volume;
  }

  /** The gain every source of the current sound runs through, so stop and the start of a sound can ramp it. */
  private makeFade(context: SinkContext): GainNode {
    const fade = context.createGain();
    fade.connect(this.input());
    this.fade = fade;
    this.shared = [fade];
    return fade;
  }

  /** One chime note: a sine with a quiet octave above it, struck at `at` and decaying to silence. */
  private note(context: SinkContext, destination: AudioNode, hz: number, at: number): void {
    const body = context.createOscillator();
    body.frequency.value = hz;
    const octave = context.createOscillator();
    octave.frequency.value = hz * 2;
    const octaveLevel = context.createGain();
    octaveLevel.gain.value = CHIME_OCTAVE_LEVEL;
    const envelope = context.createGain();
    envelope.gain.value = 0;
    const peakAt = at + CHIME_ATTACK_SECONDS;
    const silentAt = peakAt + CHIME_DECAY_SECONDS;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(CHIME_PEAK, peakAt);
    // An exponential ramp cannot reach 0, so it stops at a floor and the value is then set to 0.
    envelope.gain.exponentialRampToValueAtTime(CHIME_FLOOR, silentAt);
    envelope.gain.setValueAtTime(0, silentAt);
    body.connect(envelope);
    octave.connect(octaveLevel).connect(envelope);
    envelope.connect(destination);
    const group: Group = { sources: [body, octave], nodes: [octaveLevel, envelope], startsAt: at };
    body.onended = () => this.release(group);
    this.groups.push(group);
    body.start(at);
    octave.start(at);
    body.stop(silentAt + CHIME_ATTACK_SECONDS);
    octave.stop(silentAt + CHIME_ATTACK_SECONDS);
  }

  /** Stops a group now and takes it out of the graph. */
  private release(group: Group): void {
    this.groups = this.groups.filter((other) => other !== group);
    for (const source of group.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // A source that never started or already ended throws; it is silent either way.
      }
      source.disconnect();
    }
    for (const node of group.nodes) node.disconnect();
  }

  private applyBalance(): void {
    if (this.left) this.left.gain.value = Math.min(1, 1 - this.balanceLevel);
    if (this.right) this.right.gain.value = Math.min(1, 1 + this.balanceLevel);
  }
}
