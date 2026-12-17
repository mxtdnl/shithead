// Test helpers (not exported from the engine index).

import type { Card, SeatId } from './cards';
import type { GameState, PlayerState } from './types';

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export function player(
  hand: Card[],
  up: Card[] = [],
  down: (Card | null)[] = [null, null, null],
): PlayerState {
  return { hand, up, down, ready: true };
}

/** A frozen play-phase state. Seats not given get an unremarkable filler player. */
export function playState(opts: {
  order?: SeatId[];
  turn?: SeatId;
  stock?: Card[];
  pile?: Card[];
  burnedCount?: number;
  players?: Partial<Record<SeatId, PlayerState>>;
}): GameState {
  const order = opts.order ?? ['s0', 's1'];
  const players = {} as Record<SeatId, PlayerState>;
  for (const seat of order) {
    players[seat] =
      opts.players?.[seat] ?? player(['4C', '5C', '6C'], ['8C', '9C', 'JC'], ['QC', 'KC', 'AC']);
  }
  return deepFreeze({
    version: 10,
    phase: 'play',
    order,
    turn: opts.turn ?? (order[0] as SeatId),
    firstSeat: order[0] as SeatId,
    stock: opts.stock ?? [],
    pile: opts.pile ?? [],
    burnedCount: opts.burnedCount ?? 0,
    players,
    last: null,
    winner: null,
  });
}
