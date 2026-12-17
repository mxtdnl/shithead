import type { Rank } from '../../engine';

/** Card faces are drawn on a 250×350 viewBox (5:7, DESIGN_STYLE.md §8.1). */
export const CARD_W = 250;
export const CARD_H = 350;
/** Matches --card-radius-ratio (0.07) so the SVG corner equals the CSS corner. */
export const CARD_RADIUS = CARD_W * 0.07;

/** Rank as printed in the corner index. */
export const RANK_LABELS: Readonly<Record<Rank, string>> = {
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  T: '10',
  J: 'J',
  Q: 'Q',
  K: 'K',
  A: 'A',
};

export interface Pip {
  x: number;
  y: number;
  /** Pips in the lower half are drawn upside down, as on a real card. */
  flipped: boolean;
}

const COL = { L: 84, M: 125, R: 166 } as const;
const TOP = 70;
const BOTTOM = 280;

type Spot = readonly [keyof typeof COL, number];

const SIDE_3: Spot[] = [
  ['L', 0],
  ['L', 0.5],
  ['L', 1],
  ['R', 0],
  ['R', 0.5],
  ['R', 1],
];
const SIDE_4: Spot[] = [0, 1 / 3, 2 / 3, 1].flatMap((t): Spot[] => [
  ['L', t],
  ['R', t],
]);

/** Standard pip layouts for 2–10, as fractions of the pip area's height. */
const LAYOUTS: Readonly<Partial<Record<Rank, readonly Spot[]>>> = {
  '2': [
    ['M', 0],
    ['M', 1],
  ],
  '3': [
    ['M', 0],
    ['M', 0.5],
    ['M', 1],
  ],
  '4': [
    ['L', 0],
    ['R', 0],
    ['L', 1],
    ['R', 1],
  ],
  '5': [
    ['L', 0],
    ['R', 0],
    ['M', 0.5],
    ['L', 1],
    ['R', 1],
  ],
  '6': SIDE_3,
  '7': [...SIDE_3, ['M', 0.25]],
  '8': [...SIDE_3, ['M', 0.25], ['M', 0.75]],
  '9': [...SIDE_4, ['M', 0.5]],
  T: [...SIDE_4, ['M', 1 / 6], ['M', 5 / 6]],
};

/** Pip centres for a number card; empty for aces and court cards. */
export function pipLayout(rank: Rank): Pip[] {
  const spots = LAYOUTS[rank] ?? [];
  return spots.map(([col, t]) => ({
    x: COL[col],
    y: TOP + t * (BOTTOM - TOP),
    flipped: t > 0.5,
  }));
}

/** Pip size in card units: fewer pips, bigger pips. */
export function pipSize(rank: Rank): number {
  if (rank === '9' || rank === 'T') return 42;
  if (rank === '7' || rank === '8') return 46;
  return 50;
}
