import { describe, expect, it, vi } from 'vitest';
import { AudioEngine, GESTURE_EVENTS, installGestureUnlock } from './engine';
import { SOUND_NAMES, type AudioLevels } from './sounds';

/** Just enough of an AudioParam to record what was set. */
function param(value = 1) {
  const p = {
    value,
    setValueAtTime: vi.fn((v: number) => {
      p.value = v;
      return p;
    }),
    cancelScheduledValues: vi.fn(() => p),
    linearRampToValueAtTime: vi.fn(() => p),
    exponentialRampToValueAtTime: vi.fn(() => p),
  };
  return p;
}

/** A fake AudioContext that counts the nodes each sound builds. */
function fakeContext() {
  const created: string[] = [];
  const node = (kind: string, extra: Record<string, unknown> = {}) => {
    created.push(kind);
    const n: Record<string, unknown> = {
      connect: vi.fn((target: unknown) => target),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      ...extra,
    };
    return n;
  };
  const ctx = {
    state: 'running' as AudioContextState,
    currentTime: 0,
    sampleRate: 100,
    destination: { connect: vi.fn(), disconnect: vi.fn() },
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    createGain: () => node('gain', { gain: param() }),
    createBufferSource: () => node('source', { playbackRate: param(), buffer: null, loop: false }),
    createBiquadFilter: () => node('filter', { frequency: param(), Q: param(), type: 'lowpass' }),
    createOscillator: () => node('oscillator', { frequency: param(), type: 'sine' }),
    createConvolver: () => node('convolver', { buffer: null }),
    createConstantSource: () => node('constant', { offset: param() }),
    createBuffer: (channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
      numberOfChannels: channels,
    }),
  };
  return { ctx: ctx as unknown as AudioContext, raw: ctx, created };
}

const LEVELS: AudioLevels = {
  master: { on: true, volume: 0.8 },
  effects: { on: true, volume: 0.7 },
  ambience: { on: false, volume: 0.5 },
};

function setup(levels: AudioLevels = LEVELS) {
  const fake = fakeContext();
  const createContext = vi.fn(() => fake.ctx);
  const engine = new AudioEngine({ levels, createContext, random: () => 0.5 });
  return { engine, createContext, ...fake };
}

describe('AudioEngine', () => {
  it('creates nothing and plays nothing before the first gesture', () => {
    const { engine, createContext, created } = setup();
    engine.play('snap');
    engine.setLevels(LEVELS);
    expect(createContext).not.toHaveBeenCalled();
    expect(created).toEqual([]);
    expect(engine.context).toBeNull();
  });

  it('creates one context on unlock, with master, effects and ambience gains', () => {
    const { engine, createContext, created } = setup();
    engine.unlock();
    engine.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(created.filter((k) => k === 'gain')).toHaveLength(3);
  });

  it('resumes a suspended context on a later gesture', () => {
    const { engine, raw } = setup();
    engine.unlock();
    raw.state = 'suspended';
    engine.unlock();
    expect(raw.resume).toHaveBeenCalledTimes(1);
  });

  it('synthesises every sound once unlocked', () => {
    for (const name of SOUND_NAMES) {
      const { engine, created } = setup();
      engine.unlock();
      const before = created.length;
      engine.play(name);
      expect(created.length, name).toBeGreaterThan(before);
    }
  });

  it('mutes at once: nothing new plays and the master gain drops to zero', () => {
    const { engine, created } = setup();
    engine.unlock();
    const master = (engine as unknown as { master: { gain: { value: number } } }).master;
    expect(master.gain.value).toBe(0.8);
    engine.setLevels({ ...LEVELS, master: { on: false, volume: 0.8 } });
    expect(master.gain.value).toBe(0);
    const before = created.length;
    engine.play('snap');
    expect(created.length).toBe(before);
  });

  it('skips effects when effects are off', () => {
    const { engine, created } = setup({ ...LEVELS, effects: { on: false, volume: 0.7 } });
    engine.unlock();
    const before = created.length;
    engine.play('burn');
    expect(created.length).toBe(before);
  });

  it('starts and stops ambience with its switch, and only after a gesture', () => {
    vi.useFakeTimers();
    try {
      const { engine } = setup();
      engine.setLevels({ ...LEVELS, ambience: { on: true, volume: 0.5 } });
      expect(engine.ambiencePlaying).toBe(false);
      engine.unlock();
      expect(engine.ambiencePlaying).toBe(true);
      vi.advanceTimersByTime(2000); // crackles keep coming
      engine.setLevels({
        ...LEVELS,
        master: { on: false, volume: 0.8 },
        ambience: { on: true, volume: 0.5 },
      });
      expect(engine.ambiencePlaying).toBe(false);
      engine.setLevels({ ...LEVELS, ambience: { on: true, volume: 0.5 } });
      expect(engine.ambiencePlaying).toBe(true);
      engine.setLevels(LEVELS);
      expect(engine.ambiencePlaying).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stays silent when the browser has no Web Audio', () => {
    const engine = new AudioEngine({ levels: LEVELS, createContext: () => null });
    engine.unlock();
    engine.play('snap');
    expect(engine.context).toBeNull();
  });
});

describe('installGestureUnlock', () => {
  /** A target whose events can be marked trusted (jsdom's isTrusted cannot be forged). */
  function fakeTarget() {
    const listeners = new Map<string, (e: Event) => void>();
    return {
      addEventListener: (type: string, fn: (e: Event) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
      fire: (type: string, isTrusted: boolean) =>
        listeners.get(type)?.({ type, isTrusted } as Event),
    };
  }

  it('unlocks on trusted gestures only, until removed', () => {
    const target = fakeTarget();
    const engine = { unlock: vi.fn() };
    const remove = installGestureUnlock(
      engine,
      target as unknown as Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
    );
    // Scripted events are untrusted: they cannot unlock audio.
    target.fire('pointerdown', false);
    expect(engine.unlock).not.toHaveBeenCalled();
    for (const type of GESTURE_EVENTS) target.fire(type, true);
    expect(engine.unlock).toHaveBeenCalledTimes(GESTURE_EVENTS.length);
    remove();
    target.fire('keydown', true);
    expect(engine.unlock).toHaveBeenCalledTimes(GESTURE_EVENTS.length);
  });
});
