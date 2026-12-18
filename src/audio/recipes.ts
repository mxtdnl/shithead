// Every sound, synthesised with the Web Audio API to the recipes in DESIGN_STYLE.md §12.
// Each recipe schedules its nodes at `at` (context time) into `out` and cleans up after itself.

import type { SoundName } from './sounds';

export type Random = () => number;

/** Near-silence for exponential ramps, which cannot reach zero. */
const FLOOR = 0.0001;

type NoiseColour = 'white' | 'brown' | 'pink';

const buffers = new WeakMap<BaseAudioContext, Map<NoiseColour, AudioBuffer>>();

/** Two seconds of mono noise, made once per context and colour. */
export function noiseBuffer(
  ctx: BaseAudioContext,
  colour: NoiseColour,
  random: Random = Math.random,
): AudioBuffer {
  let cache = buffers.get(ctx);
  if (!cache) {
    cache = new Map();
    buffers.set(ctx, cache);
  }
  const cached = cache.get(colour);
  if (cached) return cached;
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  if (colour === 'white') {
    for (let i = 0; i < length; i++) data[i] = random() * 2 - 1;
  } else if (colour === 'brown') {
    // Integrated white noise, leaking back to zero.
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
  } else {
    // Paul Kellet's economical pink filter.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.15;
    }
  }
  cache.set(colour, buffer);
  return buffer;
}

function noise(
  ctx: BaseAudioContext,
  colour: NoiseColour,
  random: Random,
  loop = false,
): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, colour, random);
  src.loop = loop;
  return src;
}

function filter(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 1,
): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

function gain(ctx: BaseAudioContext, value = 0): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

/** Plays a noise source for `duration` from a random offset and disconnects the chain after. */
function burst(
  src: AudioBufferSourceNode,
  at: number,
  duration: number,
  random: Random,
  chain: AudioNode[],
) {
  // A random start point, so repeated bursts do not sound identical.
  const offset = random() * 1.5;
  src.start(at, offset, duration + 0.02);
  src.onended = () => {
    for (const node of [src, ...chain]) node.disconnect();
  };
}

export interface SnapOptions {
  /** Peak gain, 0–1. */
  peak?: number;
  /** Bandpass centre before the random pitch. */
  frequency?: number;
}

/** Card snap: 30ms of white noise → bandpass 2.2kHz (Q 1.2) → fast decay; ±8% pitch. */
export function snap(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  random: Random,
  { peak = 0.9, frequency = 2200 }: SnapOptions = {},
) {
  const pitch = 1 + (random() * 2 - 1) * 0.08;
  const src = noise(ctx, 'white', random);
  src.playbackRate.value = pitch;
  const band = filter(ctx, 'bandpass', frequency * pitch, 1.2);
  const env = gain(ctx);
  env.gain.setValueAtTime(peak, at);
  env.gain.exponentialRampToValueAtTime(FLOOR, at + 0.03);
  src.connect(band).connect(env).connect(out);
  burst(src, at, 0.03, random, [band, env]);
}

/** Card slide: 120ms of noise → lowpass sweeping 4kHz → 1kHz, soft attack. */
export function slide(ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) {
  const src = noise(ctx, 'white', random);
  const low = filter(ctx, 'lowpass', 4000, 0.7);
  low.frequency.setValueAtTime(4000, at);
  low.frequency.exponentialRampToValueAtTime(1000, at + 0.12);
  const env = gain(ctx);
  env.gain.setValueAtTime(FLOOR, at);
  env.gain.linearRampToValueAtTime(0.35, at + 0.03);
  env.gain.exponentialRampToValueAtTime(FLOOR, at + 0.12);
  src.connect(low).connect(env).connect(out);
  burst(src, at, 0.12, random, [low, env]);
}

/** Riffle: 8–14 snaps at 20–35ms random intervals, each a little quieter. */
export function riffle(ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) {
  const count = 8 + Math.floor(random() * 7);
  let t = at;
  for (let i = 0; i < count; i++) {
    snap(ctx, out, t, random, { peak: 0.7 * (1 - (i / count) * 0.75) });
    t += 0.02 + random() * 0.015;
  }
}

/** Flip: two snaps 60ms apart, the second brighter. */
export function flip(ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) {
  snap(ctx, out, at, random, { peak: 0.6 });
  snap(ctx, out, at + 0.06, random, { peak: 0.9, frequency: 3400 });
}

/** A short bandpassed pop, for the burn and the fire. */
export function crackle(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  random: Random,
  peak = 0.5,
) {
  const src = noise(ctx, 'white', random);
  const band = filter(ctx, 'bandpass', 1200 + random() * 2800, 4);
  const env = gain(ctx);
  const length = 0.008 + random() * 0.02;
  env.gain.setValueAtTime(peak * (0.4 + random() * 0.6), at);
  env.gain.exponentialRampToValueAtTime(FLOOR, at + length);
  src.connect(band).connect(env).connect(out);
  burst(src, at, length, random, [band, env]);
}

/** Burn: a 600ms whoosh (bandpass sweeping 300Hz → 1.8kHz) and 10 crackle pops over 800ms. */
export function burn(ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) {
  const src = noise(ctx, 'white', random);
  const band = filter(ctx, 'bandpass', 300, 0.9);
  band.frequency.setValueAtTime(300, at);
  band.frequency.exponentialRampToValueAtTime(1800, at + 0.6);
  const env = gain(ctx);
  env.gain.setValueAtTime(FLOOR, at);
  env.gain.linearRampToValueAtTime(0.8, at + 0.15);
  env.gain.exponentialRampToValueAtTime(FLOOR, at + 0.6);
  src.connect(band).connect(env).connect(out);
  burst(src, at, 0.6, random, [band, env]);
  for (let i = 0; i < 10; i++) crackle(ctx, out, at + random() * 0.8, random, 0.6);
}

/** One enveloped oscillator note. */
function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  frequency: number,
  {
    type = 'sine',
    peak = 0.2,
    attack = 0.08,
    decay = 0.4,
  }: {
    type?: OscillatorType;
    peak?: number;
    attack?: number;
    decay?: number;
  } = {},
) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  const env = gain(ctx);
  env.gain.setValueAtTime(FLOOR, at);
  env.gain.linearRampToValueAtTime(peak, at + attack);
  env.gain.exponentialRampToValueAtTime(FLOOR, at + attack + decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
  osc.onended = () => {
    osc.disconnect();
    env.disconnect();
  };
}

const E5 = 659.25;
const B5 = 987.77;
const C5 = 523.25;
const G5 = 783.99;

/** Turn chime: two soft sine notes, E5 then B5, 80ms attack, 400ms decay — a glass clink. */
export function chime(ctx: BaseAudioContext, out: AudioNode, at: number) {
  note(ctx, out, at, E5, { peak: 0.12 });
  note(ctx, out, at + 0.09, B5, { peak: 0.09 });
}

/** A generated reverb impulse: two seconds of decaying stereo noise. */
function impulse(ctx: BaseAudioContext, random: Random, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
  }
  return buffer;
}

/** Win: C5, E5, G5 rising (sine with a triangle edge) into a short generated reverb. */
export function win(ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) {
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, random);
  const wet = gain(ctx, 0.35);
  const dry = gain(ctx, 1);
  reverb.connect(wet).connect(out);
  dry.connect(out);
  dry.connect(reverb);
  [C5, E5, G5].forEach((f, i) => {
    const t = at + i * 0.16;
    note(ctx, dry, t, f, { type: 'sine', peak: 0.14, attack: 0.02, decay: 0.6 });
    note(ctx, dry, t, f, { type: 'triangle', peak: 0.05, attack: 0.02, decay: 0.4 });
  });
  // Let the tail ring out, then free the graph.
  const end = ctx.createConstantSource();
  end.offset.value = 0;
  end.connect(dry);
  end.start(at);
  end.stop(at + 3);
  end.onended = () => {
    for (const node of [end, dry, reverb, wet]) node.disconnect();
  };
}

export type Recipe = (ctx: BaseAudioContext, out: AudioNode, at: number, random: Random) => void;

export const RECIPES: Record<SoundName, Recipe> = {
  snap: (ctx, out, at, random) => snap(ctx, out, at, random),
  slide,
  riffle,
  flip,
  burn,
  chime: (ctx, out, at) => chime(ctx, out, at),
  win,
};

/** Looped fire crackle and room tone, started and stopped as one. */
export interface Ambience {
  stop(): void;
}

/**
 * Fire: brown noise → lowpass 400Hz at low gain, with crackles every 80–600ms.
 * Room tone: pink noise → bandpass 200–800Hz under a slow 0.07Hz gain LFO.
 */
export function startAmbience(
  ctx: BaseAudioContext,
  out: AudioNode,
  random: Random = Math.random,
  timers: {
    set: (fn: () => void, ms: number) => unknown;
    clear: (id: unknown) => void;
  } = {
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  },
): Ambience {
  const now = ctx.currentTime;
  const bed = gain(ctx, FLOOR);
  bed.gain.setValueAtTime(FLOOR, now);
  bed.gain.exponentialRampToValueAtTime(1, now + 1.5);
  bed.connect(out);

  const fire = noise(ctx, 'brown', random, true);
  const fireLow = filter(ctx, 'lowpass', 400, 0.7);
  const fireGain = gain(ctx, 0.35);
  fire.connect(fireLow).connect(fireGain).connect(bed);
  fire.start(now);

  const room = noise(ctx, 'pink', random, true);
  const roomHigh = filter(ctx, 'highpass', 200, 0.7);
  const roomLow = filter(ctx, 'lowpass', 800, 0.7);
  const roomGain = gain(ctx, 0.18);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const depth = gain(ctx, 0.08);
  lfo.connect(depth).connect(roomGain.gain);
  room.connect(roomHigh).connect(roomLow).connect(roomGain).connect(bed);
  room.start(now);
  lfo.start(now);

  let timer: unknown = null;
  let running = true;
  const tick = () => {
    if (!running) return;
    crackle(ctx, bed, ctx.currentTime + 0.01, random, 0.25);
    timer = timers.set(tick, 80 + random() * 520);
  };
  timer = timers.set(tick, 80 + random() * 520);

  return {
    stop() {
      if (!running) return;
      running = false;
      timers.clear(timer);
      const t = ctx.currentTime;
      bed.gain.cancelScheduledValues(t);
      bed.gain.setValueAtTime(Math.max(bed.gain.value, FLOOR), t);
      bed.gain.exponentialRampToValueAtTime(FLOOR, t + 0.25);
      for (const src of [fire, room, lfo]) src.stop(t + 0.3);
      lfo.onended = () => {
        for (const node of [
          fire,
          fireLow,
          fireGain,
          room,
          roomHigh,
          roomLow,
          roomGain,
          lfo,
          depth,
          bed,
        ]) {
          node.disconnect();
        }
      };
    },
  };
}
