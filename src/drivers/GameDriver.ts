// The seam between a game and the screens that show it (BUILD_PLAN.md §3.1, §3.6).
// LocalDriver runs the engine in memory; FirebaseDriver syncs it over the Realtime Database.

import type { GameState, Move, RuleErrorCode, SeatId } from '../engine';

/** Who sits in a seat. */
export type SeatKind = 'human' | 'bot';

/** Who is playing the seat right now: its player, or the house bot standing in. */
export type SeatController = 'self' | 'bot';

/** Whether the seat's player is connected. */
export type SeatPresence = 'online' | 'offline';

export interface SeatMeta {
  name: string;
  kind: SeatKind;
  presence: SeatPresence;
  controller: SeatController;
  /** While offline: seconds until the landlord takes over. */
  awaySecondsLeft?: number;
  /** The whole wait before a takeover, in seconds (for the countdown ring). */
  awayGraceSeconds?: number;
}

/** Everything a screen needs to draw the table, from one viewer's chair. */
export interface DriverSnapshot {
  state: GameState;
  /** Metadata for every seat in `state.order`. */
  seats: Readonly<Partial<Record<SeatId, SeatMeta>>>;
  /** The seat this client plays. */
  viewerSeat: SeatId;
}

export type DriverErrorCode =
  | RuleErrorCode
  /** Another client's move landed first, or the move no longer fits (FirebaseDriver). */
  | 'STALE_OR_ILLEGAL'
  /** The driver has been disposed. */
  | 'DISPOSED';

export type SubmitResult =
  { ok: true; value: undefined } | { ok: false; error: { code: DriverErrorCode; message: string } };

export type DriverListener = (snapshot: DriverSnapshot) => void;

export interface SubmitOptions {
  /**
   * Apply the move only if the game is still at this version; otherwise refuse
   * it with STALE_OR_ILLEGAL. Bots pass the version they decided on.
   */
  expectedVersion?: number;
}

export interface GameDriver {
  /**
   * Calls `listener` with the current snapshot at once (if there is one) and
   * again after every change. Returns an unsubscribe function.
   */
  subscribe(listener: DriverListener): () => void;
  /** Applies a move for any seat; resolves once it is accepted or refused. */
  submit(move: Move, opts?: SubmitOptions): Promise<SubmitResult>;
  /** Stops all listeners and refuses further moves. */
  dispose(): void;
}
