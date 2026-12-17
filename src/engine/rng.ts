// Random number sources. The engine never calls Math.random(): randomness is injected.

import type { Card } from './cards';

export interface Rng {
  /** A float in [0, 1). */
  next(): number;
}

/** Deterministic generator (mulberry32) for tests, e2e and seeded deals. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Cryptographically strong generator for real games. */
export function cryptoRng(): Rng {
  const buffer = new Uint32Array(1);
  return {
    next() {
      globalThis.crypto.getRandomValues(buffer);
      return (buffer[0] as number) / 4294967296;
    },
  };
}

/** A whole number in [0, n). */
export function randomInt(rng: Rng, n: number): number {
  return Math.floor(rng.next() * n);
}

/** Fisher–Yates shuffle. Returns a new array; the input is not modified. */
export function shuffle<T extends Card>(cards: readonly T[], rng: Rng): T[] {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}
