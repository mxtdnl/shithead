import type { PileRequirement, Rank } from '../../engine';

/** Rank as said on the plaque: "9", "10", "Jack". */
export const RANK_WORDS: Readonly<Record<Rank, string>> = {
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  T: '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
  A: 'Ace',
};

/** The pile rule in words (DESIGN_STYLE.md §8.5). */
export function pileStatusText(req: PileRequirement): string {
  const under = req.hiddenByThree ? ' (under the 3)' : '';
  switch (req.kind) {
    case 'any':
      return 'Anything goes';
    case 'sevenOrLower':
      return `7 or lower${under}`;
    case 'beat':
      return `Beat ${req.rank ? RANK_WORDS[req.rank] : ''}${under}`;
  }
}
