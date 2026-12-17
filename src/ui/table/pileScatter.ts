import type { Card } from '../../engine';

/**
 * Stable "thrown, not stacked" scatter for a pile card (DESIGN_STYLE.md §8.5),
 * seeded from the card code so a card keeps its angle wherever it is drawn.
 * Each value is in [-1, 1]; CSS multiplies by --pile-scatter-rotate (±6°) and
 * --pile-scatter-offset.
 */
export interface PileScatter {
  rotate: number;
  x: number;
  y: number;
}

/** Degrees either way that a rotate of ±1 stands for: matches --pile-scatter-rotate. */
export const PILE_SCATTER_DEGREES = 6;

/** FNV-1a, 32-bit. */
function hash(text: string, salt: number): number {
  let h = (0x811c9dc5 ^ salt) >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Final avalanche so neighbouring codes spread out.
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

/** Maps a hash to [-1, 1]. */
function unit(h: number): number {
  return (h / 0xffffffff) * 2 - 1;
}

export function pileScatter(card: Card): PileScatter {
  return {
    rotate: unit(hash(card, 1)),
    x: unit(hash(card, 2)),
    y: unit(hash(card, 3)),
  };
}

/** The card's rotation in degrees, within ±6°. */
export function pileRotation(card: Card): number {
  return pileScatter(card).rotate * PILE_SCATTER_DEGREES;
}
