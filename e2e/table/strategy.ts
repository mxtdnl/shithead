// A deterministic player for driving /dev/table in e2e tests. Pure: runs in Node.

import {
  currentSource,
  isQuartetOnTop,
  legalMoves,
  rankOf,
  rankValue,
  type Card,
  type GameState,
  type Move,
  type SeatId,
} from '../../src/engine';

type PlayMove = Extract<Move, { type: 'play' }>;

const SPECIAL_ORDER = ['3', '2', 'T'];

/** Moves of the seat to act that play cards (from hand or upcards). */
export function plays(state: GameState, seat: SeatId = state.turn): PlayMove[] {
  return legalMoves(state, seat).filter((m): m is PlayMove => m.type === 'play');
}

/** A play that would leave four of a kind on top of the pile. */
export function quartetPlay(state: GameState, seat: SeatId = state.turn): PlayMove | null {
  return plays(state, seat).find((m) => isQuartetOnTop([...state.pile, ...m.cards])) ?? null;
}

/** Largest set of each rank, lowest rank first. */
function largestSets(moves: readonly PlayMove[]): PlayMove[] {
  const best = new Map<string, PlayMove>();
  for (const m of moves) {
    const rank = rankOf(m.cards[0] as Card);
    const cur = best.get(rank);
    if (!cur || m.cards.length > cur.cards.length) best.set(rank, m);
  }
  return [...best.values()].sort(
    (a, b) => rankValue(rankOf(a.cards[0] as Card)) - rankValue(rankOf(b.cards[0] as Card)),
  );
}

/**
 * Quartet if possible; else all cards of the lowest ordinary rank; else a 3,
 * 2 or 10; downcards left to right; pick up when nothing else will do.
 */
export function chooseMove(state: GameState, seat: SeatId = state.turn): Move {
  const moves = legalMoves(state, seat);
  const quartet = quartetPlay(state, seat);
  if (quartet) return quartet;
  const sets = largestSets(moves.filter((m): m is PlayMove => m.type === 'play'));
  const ordinary = sets.find((m) => !SPECIAL_ORDER.includes(rankOf(m.cards[0] as Card)));
  if (ordinary) return ordinary;
  for (const r of SPECIAL_ORDER) {
    const special = sets.find((m) => rankOf(m.cards[0] as Card) === r);
    if (special) return special;
  }
  const down = moves.find((m) => m.type === 'playDown');
  if (down) return down;
  const first = moves[0];
  if (!first) throw new Error(`No legal move for ${seat}`);
  return first;
}

export function sourceOf(state: GameState, seat: SeatId = state.turn) {
  return state.phase === 'play' ? currentSource(state, seat) : 'none';
}
