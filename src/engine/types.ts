// Engine state and move types (BUILD_PLAN.md §3.3).

import type { Card, Rank, SeatId } from './cards';

export interface PlayerState {
  hand: Card[];
  up: Card[];
  /** Always length 3; null = played. */
  down: (Card | null)[];
  /** Rearrange phase only. */
  ready: boolean;
}

export type Phase = 'rearrange' | 'play' | 'finished';

export interface GameState {
  /** +1 on every accepted move. */
  version: number;
  phase: Phase;
  /** Clockwise turn order. */
  order: SeatId[];
  /** Whose turn (meaningful in 'play'). */
  turn: SeatId;
  firstSeat: SeatId;
  /** Index 0 = top. */
  stock: Card[];
  /** Last element = top. */
  pile: Card[];
  burnedCount: number;
  /** Only the seats in `order` are present. */
  players: Record<SeatId, PlayerState>;
  /** For animation, sound and announcements. */
  last: LastAction | null;
  winner: SeatId | null;
}

export type Move =
  | { type: 'swap'; seat: SeatId; handCard: Card; upCard: Card }
  | { type: 'ready'; seat: SeatId }
  | { type: 'play'; seat: SeatId; cards: Card[] }
  | { type: 'playDown'; seat: SeatId; slot: 0 | 1 | 2 }
  | { type: 'pickup'; seat: SeatId };

export type LastAction =
  | {
      type: 'play';
      seat: SeatId;
      cards: Card[];
      source: 'hand' | 'up' | 'down';
      burned: 'ten' | 'quartet' | null;
      drew: number;
    }
  | { type: 'failedDown'; seat: SeatId; card: Card; pickedUp: number }
  | { type: 'pickup'; seat: SeatId; pickedUp: number }
  | { type: 'swap'; seat: SeatId }
  | { type: 'ready'; seat: SeatId }
  | { type: 'start'; firstSeat: SeatId };

export type RuleErrorCode =
  | 'WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'CARD_NOT_IN_SOURCE'
  | 'WRONG_SOURCE'
  | 'MIXED_RANKS'
  | 'EMPTY_PLAY'
  | 'ILLEGAL_RANK'
  | 'EMPTY_PILE_PICKUP'
  | 'SLOT_EMPTY'
  | 'ALREADY_READY'
  | 'UNKNOWN_SEAT';

export type Result<T> =
  { ok: true; value: T } | { ok: false; error: { code: RuleErrorCode; message: string } };

export interface PileRequirement {
  kind: 'any' | 'beat' | 'sevenOrLower';
  rank?: Rank;
  hiddenByThree: boolean;
}
