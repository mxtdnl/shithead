// Pure legality rules (README "The effective top card", "A legal play", "Quartet").

import { isSpecial, rankOf, rankValue, type Card, type Rank } from './cards';
import type { PileRequirement } from './types';

/** The topmost card of the pile that is not a 3; null if the pile is empty or only 3s. */
export function effectiveTop(pile: readonly Card[]): Card | null {
  for (let i = pile.length - 1; i >= 0; i--) {
    const card = pile[i] as Card;
    if (rankOf(card) !== '3') return card;
  }
  return null;
}

/**
 * What the next play must satisfy (ignoring 2, 3 and 10, which are always legal).
 * `rank` is the effective top card's rank when there is one.
 * `hiddenByThree` is true when the top card of the pile is a 3.
 */
export function pileRequirement(pile: readonly Card[]): PileRequirement {
  const top = pile[pile.length - 1];
  const hiddenByThree = top !== undefined && rankOf(top) === '3';
  const eff = effectiveTop(pile);
  if (eff === null) return { kind: 'any', hiddenByThree };
  const rank = rankOf(eff);
  if (rank === '2') return { kind: 'any', rank, hiddenByThree };
  if (rank === '7') return { kind: 'sevenOrLower', rank, hiddenByThree };
  return { kind: 'beat', rank, hiddenByThree };
}

/** Whether a set of this rank may be played on the pile (README "A legal play"). */
export function isLegalRank(rank: Rank, pile: readonly Card[]): boolean {
  if (isSpecial(rank)) return true;
  const req = pileRequirement(pile);
  switch (req.kind) {
    case 'any':
      return true;
    case 'sevenOrLower':
      return rankValue(rank) <= 7;
    case 'beat':
      return rankValue(rank) >= rankValue(req.rank as Rank);
  }
}

/** True when the top four cards of the pile are consecutive cards of one rank. */
export function isQuartetOnTop(pile: readonly Card[]): boolean {
  if (pile.length < 4) return false;
  const rank = rankOf(pile[pile.length - 1] as Card);
  for (let i = pile.length - 4; i < pile.length; i++) {
    if (rankOf(pile[i] as Card) !== rank) return false;
  }
  return true;
}
