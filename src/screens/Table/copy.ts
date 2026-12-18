// Table copy (DESIGN_STYLE.md §13).

import { rankOf, type Card, type LastAction, type SeatId } from '../../engine';
import { RANK_WORDS } from '../../ui';

type Names = Partial<Record<SeatId, string>>;

const nameOf = (names: Names, seat: SeatId) => names[seat] ?? 'Someone';

/** "a 9", "an 8", "an Ace". */
export function aCard(card: Card): string {
  const word = RANK_WORDS[rankOf(card)];
  return `${/^(8|A)/.test(word) ? 'an' : 'a'} ${word}`;
}

/** "Your round" or "Sam's round". */
export function roundLine(turn: SeatId, viewer: SeatId, names: Names): string {
  return turn === viewer ? 'Your round' : `${nameOf(names, turn)}'s round`;
}

export const REARRANGE_LINE = 'Set out your table cards';
export const MUST_PICK_UP = 'Nothing to play — pick up the pile';

/** The toast for what just happened, if it deserves one. */
export function toastFor(
  last: LastAction | null,
  names: Names,
): { message: string; tone: 'info' | 'error' } | null {
  if (!last) return null;
  if (last.type === 'play' && last.burned === 'ten')
    return { message: 'Into the fire!', tone: 'info' };
  if (last.type === 'play' && last.burned === 'quartet') {
    return { message: 'Four of a kind — into the fire!', tone: 'info' };
  }
  if (last.type === 'failedDown') {
    return {
      message: `${nameOf(names, last.seat)} turned ${aCard(last.card)}. Pick up!`,
      tone: 'error',
    };
  }
  return null;
}
