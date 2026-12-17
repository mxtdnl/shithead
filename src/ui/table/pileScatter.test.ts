import { describe, expect, it } from 'vitest';
import { fullDeck, type Card } from '../../engine';
import { PILE_SCATTER_DEGREES, pileRotation, pileScatter } from './pileScatter';

describe('pileScatter', () => {
  const deck = fullDeck();

  it('is deterministic per card', () => {
    for (const card of deck) {
      expect(pileScatter(card)).toEqual(pileScatter(card));
      expect(pileRotation(card)).toBe(pileRotation(card));
    }
  });

  it('pins known values so the pile looks the same on every machine', () => {
    const snapshot = Object.fromEntries(
      ['9H', 'TS', '3D', 'AS'].map((c) => [c, pileRotation(c as Card).toFixed(4)]),
    );
    expect(snapshot).toMatchInlineSnapshot(`
      {
        "3D": "-5.8180",
        "9H": "-3.1550",
        "AS": "0.9228",
        "TS": "3.3349",
      }
    `);
  });

  it('keeps rotations within ±6° and offsets within ±1', () => {
    for (const card of deck) {
      const s = pileScatter(card);
      for (const v of [s.rotate, s.x, s.y]) {
        expect(v).toBeGreaterThanOrEqual(-1);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(pileRotation(card))).toBeLessThanOrEqual(PILE_SCATTER_DEGREES);
    }
  });

  it('varies between cards, both ways', () => {
    const rotations = deck.map(pileRotation);
    expect(new Set(rotations.map((r) => r.toFixed(3))).size).toBeGreaterThan(48);
    expect(rotations.some((r) => r < -3)).toBe(true);
    expect(rotations.some((r) => r > 3)).toBe(true);
  });
});
