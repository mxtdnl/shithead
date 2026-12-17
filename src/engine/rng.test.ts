import { describe, expect, it } from 'vitest';
import { fullDeck } from './cards';
import { createRng, cryptoRng, randomInt, shuffle } from './rng';

const take = (rng: { next(): number }, n: number) => Array.from({ length: n }, () => rng.next());

describe('rng', () => {
  it('a seeded rng is reproducible', () => {
    expect(take(createRng(42), 20)).toEqual(take(createRng(42), 20));
  });

  it('different seeds give different sequences', () => {
    expect(take(createRng(1), 5)).not.toEqual(take(createRng(2), 5));
  });

  it('values lie in [0, 1)', () => {
    for (const rng of [createRng(7), cryptoRng()]) {
      for (const x of take(rng, 1000)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(1);
      }
    }
  });

  it('randomInt stays in range', () => {
    const rng = createRng(3);
    for (let i = 0; i < 500; i++) {
      const n = randomInt(rng, 5);
      expect(Number.isInteger(n) && n >= 0 && n < 5).toBe(true);
    }
  });

  it('shuffle is a permutation, does not mutate, and is reproducible with a seed', () => {
    const deck = Object.freeze(fullDeck());
    const a = shuffle(deck, createRng(99));
    expect([...a].sort()).toEqual([...deck].sort());
    expect(a).not.toEqual(deck);
    expect(shuffle(deck, createRng(99))).toEqual(a);
  });

  it('shuffle handles empty and single-card lists', () => {
    expect(shuffle([], createRng(1))).toEqual([]);
    expect(shuffle(['AS'], createRng(1))).toEqual(['AS']);
  });
});
