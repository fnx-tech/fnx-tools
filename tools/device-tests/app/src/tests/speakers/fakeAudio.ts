import { vi } from 'vitest';

/** One audio parameter as the fake records it. */
export class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  cancelScheduledValues = vi.fn();
}

class FakeNode {
  connect = vi.fn((target: unknown) => target);
  disconnect = vi.fn();
  channelCount = 2;
  channelCountMode = 'max';
  channelInterpretation = 'speakers';
}

export class FakeOscillator extends FakeNode {
  frequency = new FakeParam();
  start = vi.fn();
  stop = vi.fn();
  onended: (() => void) | null = null;
}

export class FakeGain extends FakeNode {
  gain = new FakeParam();
}

export class FakePanner extends FakeNode {
  pan = new FakeParam();
}

/** Stands in for `AudioContext` in jsdom, which has none, and keeps every node it made. */
export class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  /** Makes every `resume()` reject, as a browser may when the context cannot be woken. */
  static resumeRejects = false;
  currentTime = 0;
  destination = new FakeNode();
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  panners: FakePanner[] = [];
  close = vi.fn(() => Promise.resolve());
  resume = vi.fn(() => (FakeAudioContext.resumeRejects ? Promise.reject(new Error('cannot resume')) : Promise.resolve()));

  constructor() {
    FakeAudioContext.made.push(this);
  }

  createOscillator() {
    const node = new FakeOscillator();
    this.oscillators.push(node);
    return node;
  }

  createGain() {
    const node = new FakeGain();
    node.gain.value = 1;
    this.gains.push(node);
    return node;
  }

  createStereoPanner() {
    const node = new FakePanner();
    this.panners.push(node);
    return node;
  }

  createChannelSplitter() {
    return new FakeNode();
  }

  createChannelMerger() {
    return new FakeNode();
  }
}

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** Puts the fake on `window`, with the `ResizeObserver` the Slider needs and jsdom lacks; returns the undo. */
export function installFakeAudio(): () => void {
  FakeAudioContext.made = [];
  FakeAudioContext.resumeRejects = false;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  return () => vi.unstubAllGlobals();
}
