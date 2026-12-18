// One AudioContext for the app, made on the first user gesture (DESIGN_STYLE.md §12).
// Graph: effects ─┐
//                 ├─ master ─ destination
//      ambience ──┘

import { RECIPES, startAmbience, type Ambience, type Random } from './recipes';
import type { AudioLevels, Channel, SoundName, SoundPlayer } from './sounds';

export interface AudioEngineOptions {
  levels: AudioLevels;
  /** Makes the context; tests inject a fake. Default: `new AudioContext()`. */
  createContext?: () => AudioContext | null;
  random?: Random;
}

function defaultContext(): AudioContext | null {
  const Ctor =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  return Ctor ? new Ctor() : null;
}

const level = (c: Channel) => (c.on ? c.volume : 0);

export class AudioEngine implements SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private ambience: Ambience | null = null;
  private levels: AudioLevels;
  private readonly createContext: () => AudioContext | null;
  private readonly random: Random;

  constructor(opts: AudioEngineOptions) {
    this.levels = opts.levels;
    this.createContext = opts.createContext ?? defaultContext;
    this.random = opts.random ?? Math.random;
  }

  /** The context, once a gesture has made it. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  /** True while ambience is looping. */
  get ambiencePlaying(): boolean {
    return this.ambience !== null;
  }

  /**
   * Call from a user gesture: creates the context the first time, resumes it if the
   * browser suspended it, and starts ambience if it is on. Safe to call on every gesture.
   */
  unlock(): void {
    if (!this.ctx) {
      let ctx: AudioContext | null = null;
      try {
        ctx = this.createContext();
      } catch {
        ctx = null;
      }
      if (!ctx) return;
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.effects = ctx.createGain();
      this.ambienceBus = ctx.createGain();
      this.effects.connect(this.master);
      this.ambienceBus.connect(this.master);
      this.master.connect(ctx.destination);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    this.syncAmbience();
  }

  /** New levels from the settings: gains change at once (mute is instant). */
  setLevels(levels: AudioLevels): void {
    this.levels = levels;
    this.applyGains();
    this.syncAmbience();
  }

  /** Plays a sound `delay` seconds from now; silent before the first gesture or when muted. */
  play(name: SoundName, delay = 0): void {
    const { ctx, effects } = this;
    if (!ctx || !effects || ctx.state === 'closed') return;
    if (level(this.levels.master) === 0 || level(this.levels.effects) === 0) return;
    RECIPES[name](ctx, effects, ctx.currentTime + Math.max(0, delay), this.random);
  }

  private applyGains() {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const set = (node: GainNode | null, value: number) => {
      if (!node) return;
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(value, t);
    };
    set(this.master, level(this.levels.master));
    set(this.effects, level(this.levels.effects));
    set(this.ambienceBus, level(this.levels.ambience));
  }

  private syncAmbience() {
    const wanted =
      this.ctx !== null && level(this.levels.master) > 0 && level(this.levels.ambience) > 0;
    if (wanted && !this.ambience && this.ctx && this.ambienceBus) {
      this.ambience = startAmbience(this.ctx, this.ambienceBus, this.random);
    } else if (!wanted && this.ambience) {
      this.ambience.stop();
      this.ambience = null;
    }
  }

  /** Stops ambience and closes the context. */
  dispose(): void {
    this.ambience?.stop();
    this.ambience = null;
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = this.effects = this.ambienceBus = null;
  }
}

/** Events that count as a user gesture for audio (user activation). */
export const GESTURE_EVENTS = ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const;

/**
 * Unlocks `engine` on every user gesture on `target`. Nothing is created until the first
 * one. Returns a function that removes the listeners.
 */
export function installGestureUnlock(
  engine: Pick<AudioEngine, 'unlock'>,
  target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const onGesture = (event: Event) => {
    if (!event.isTrusted) return;
    engine.unlock();
  };
  for (const type of GESTURE_EVENTS) {
    target.addEventListener(type, onGesture, { capture: true, passive: true });
  }
  return () => {
    for (const type of GESTURE_EVENTS) {
      target.removeEventListener(type, onGesture, { capture: true });
    }
  };
}
