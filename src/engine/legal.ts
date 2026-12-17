// Enumerating legal moves (for bots, hints and property tests).

import { RANKS, rankOf, type Card, type SeatId } from './cards';
import { currentSource } from './game';
import { isLegalRank } from './rules';
import type { GameState, Move } from './types';

/** Every non-empty subset of `cards`, by size and then in index order. */
function subsets(cards: readonly Card[]): Card[][] {
  const out: Card[][] = [];
  const n = cards.length;
  const build = (start: number, size: number, picked: Card[]): void => {
    if (picked.length === size) {
      out.push([...picked]);
      return;
    }
    for (let i = start; i < n; i++) build(i + 1, size, [...picked, cards[i] as Card]);
  };
  for (let size = 1; size <= n; size++) build(0, size, []);
  return out;
}

/**
 * Every move `seat` may legally make now, in a deterministic order.
 * Rearrange phase: each hand/upcard swap, then 'ready' (none once ready).
 * Play phase, on the seat's turn: plays of every legal rank (low to high), each
 * subset of that rank's cards in the current source; or each non-empty downcard
 * slot; then 'pickup' when the pile is not empty. Otherwise none.
 */
export function legalMoves(state: GameState, seat: SeatId): Move[] {
  if (!state.order.includes(seat)) return [];
  const p = state.players[seat];
  if (state.phase === 'rearrange') {
    if (p.ready) return [];
    const moves: Move[] = [];
    for (const handCard of p.hand) {
      for (const upCard of p.up) moves.push({ type: 'swap', seat, handCard, upCard });
    }
    moves.push({ type: 'ready', seat });
    return moves;
  }
  if (state.phase !== 'play' || state.turn !== seat) return [];

  const moves: Move[] = [];
  const source = currentSource(state, seat);
  if (source === 'hand' || source === 'up') {
    const cards = source === 'hand' ? p.hand : p.up;
    for (const rank of RANKS) {
      if (!isLegalRank(rank, state.pile)) continue;
      const ofRank = cards.filter((c) => rankOf(c) === rank);
      for (const set of subsets(ofRank)) moves.push({ type: 'play', seat, cards: set });
    }
  } else if (source === 'down') {
    for (const slot of [0, 1, 2] as const) {
      if (p.down[slot] != null) moves.push({ type: 'playDown', seat, slot });
    }
  }
  if (state.pile.length > 0) moves.push({ type: 'pickup', seat });
  return moves;
}
