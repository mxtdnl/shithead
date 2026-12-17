// Plain-English descriptions of moves for the live region and toasts (DESIGN_STYLE.md §13).

import { cardName, rankName, rankOf, type Card, type Rank, type SeatId } from './cards';
import type { LastAction } from './types';

const COUNT_WORDS = ['no', 'a', 'two', 'three', 'four'];

function rankWord(rank: Rank, plural: boolean): string {
  const word = rankName(rank).toLowerCase();
  if (!plural) return word;
  return word === 'six' ? 'sixes' : `${word}s`;
}

/** "a nine", "an eight", "two nines", "four aces". */
function describeSet(cards: readonly Card[]): string {
  const rank = rankOf(cards[0] as Card);
  const n = cards.length;
  if (n === 1) {
    const word = rankWord(rank, false);
    return `${/^[ae]/.test(word) ? 'an' : 'a'} ${word}`;
  }
  return `${COUNT_WORDS[n] ?? String(n)} ${rankWord(rank, true)}`;
}

/** "the four of clubs". */
function theCard(card: Card): string {
  return `the ${cardName(card).toLowerCase()}`;
}

/**
 * One British English sentence describing `last`, e.g. "Sam played two nines",
 * "Sam played a ten — into the fire!", "Alex picked up 7 cards",
 * "Jo turned the four of clubs. Pick up!". Pass `winner` (the state's winner)
 * to append "Sam wins!" when the action ended the game.
 */
export function describeAction(
  last: LastAction,
  names: Partial<Record<SeatId, string>>,
  winner: SeatId | null = null,
): string {
  const name = (seat: SeatId): string => names[seat] ?? 'Someone';
  let text: string;
  switch (last.type) {
    case 'play': {
      const what =
        last.source === 'down'
          ? `${name(last.seat)} turned ${theCard(last.cards[0] as Card)}`
          : `${name(last.seat)} played ${describeSet(last.cards)}`;
      text =
        last.burned === 'ten'
          ? `${what} — into the fire!`
          : last.burned === 'quartet'
            ? `${what}. Four of a kind — into the fire!`
            : what;
      break;
    }
    case 'failedDown':
      text = `${name(last.seat)} turned ${theCard(last.card)}. Pick up!`;
      break;
    case 'pickup':
      text = `${name(last.seat)} picked up ${last.pickedUp} ${last.pickedUp === 1 ? 'card' : 'cards'}`;
      break;
    case 'swap':
      text = `${name(last.seat)} swapped a card`;
      break;
    case 'ready':
      text = `${name(last.seat)} is ready`;
      break;
    case 'start':
      text = `${name(last.firstSeat)} goes first`;
      break;
  }
  if (winner !== null && last.type === 'play' && last.seat === winner) {
    text = `${/[!.]$/.test(text) ? text : `${text}.`} ${name(winner)} wins!`;
  }
  return text;
}
