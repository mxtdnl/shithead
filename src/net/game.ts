// Game sync over the Realtime Database (BUILD_PLAN.md §3.4, §3.6): moves as versioned
// transactions, starting and rematching, results, and seat control.

import {
  get,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  update,
  type Database,
} from 'firebase/database';
import {
  applyMove,
  chooseFirstSeat,
  createGame,
  cryptoRng,
  fromDb,
  SEAT_IDS,
  toDb,
  type DbGame,
  type GameState,
  type Move,
  type PlayerState,
  type RuleErrorCode,
  type Rng,
  type SeatId,
} from '../engine';
import {
  buildResult,
  resultKey,
  survivingShitheads,
  type DbResult,
  type DbResults,
} from './results';
import { roomPath, type NetContext } from './rooms';
import { MIN_PLAYERS, type DbMeta, type DbPresenceMap, type DbSeats } from './types';

/** The game node: toDb(GameState) plus who wrote it and when. */
export interface DbRoomGame extends DbGame {
  updatedBy: string;
  updatedAt: number;
}

export interface RoomHandlers {
  meta?: (meta: DbMeta | null) => void;
  seats?: (seats: DbSeats | null) => void;
  presence?: (presence: DbPresenceMap | null) => void;
  /** The parsed game; null when there is none (or it cannot be read). */
  game?: (game: GameState | null) => void;
  results?: (results: DbResults | null) => void;
}

/**
 * Follows the parts of a room named in `handlers`. `onError` is called when a listener is
 * cancelled (usually: no longer a member). Returns a function that stops listening.
 */
export function watchRoom(
  db: Database,
  code: string,
  handlers: RoomHandlers,
  onError?: (error: Error) => void,
): () => void {
  const stops: (() => void)[] = [];
  const listen = (path: string, fn: (value: unknown) => void) => {
    stops.push(
      onValue(
        ref(db, roomPath(code, path)),
        (snap) => fn(snap.val()),
        (error) => onError?.(error),
      ),
    );
  };
  const { meta, seats, presence, game, results } = handlers;
  if (meta) listen('meta', (v) => meta(v as DbMeta | null));
  if (seats) listen('seats', (v) => seats(v as DbSeats | null));
  if (presence) listen('presence', (v) => presence(v as DbPresenceMap | null));
  if (results) listen('results', (v) => results(v as DbResults | null));
  if (game) listen('game', (v) => game(parseGame(v)));
  return () => {
    for (const stop of stops.splice(0)) stop();
  };
}

/** fromDb, or null for a missing or unreadable game. */
export function parseGame(value: unknown): GameState | null {
  if (value === null || value === undefined) return null;
  try {
    return fromDb(value);
  } catch {
    return null;
  }
}

function dbGame(state: GameState, uid: string): DbRoomGame {
  return {
    ...toDb(state),
    updatedBy: uid,
    updatedAt: serverTimestamp() as unknown as number,
  };
}

export type MoveResult =
  | { ok: true; state: GameState }
  | {
      ok: false;
      code: 'STALE_OR_ILLEGAL';
      message: string;
      /** The engine's reason, when the move was illegal against the latest state. */
      rule?: RuleErrorCode;
    };

export interface SubmitMoveOptions {
  /** Apply only if the game is still at this version (bots). */
  expectedVersion?: number;
  /** The version the player was looking at: a refusal at a later version reads as stale. */
  seenVersion?: number;
}

export const STALE_MESSAGE = 'Too slow — the table moved on.';

/**
 * Applies a move with a transaction on rooms/{code}/game (BUILD_PLAN.md §3.6):
 * 1. a null current value (cache not loaded) is returned unchanged, so the SDK retries
 *    with the server's value;
 * 2. fromDb → applyMove on every attempt; an illegal move aborts with STALE_OR_ILLEGAL;
 * 3. toDb(next) with version + 1 (applyMove's), updatedBy and a server timestamp.
 */
export async function submitMove(
  ctx: NetContext,
  code: string,
  move: Move,
  opts: SubmitMoveOptions = {},
): Promise<MoveResult> {
  let refusal: { message: string; rule?: RuleErrorCode; version: number } | null = null;
  let next: GameState | null = null;
  try {
    const result = await runTransaction(
      ref(ctx.db, roomPath(code, 'game')),
      (current: unknown) => {
        refusal = null;
        next = null;
        if (current === null) return current;
        let state: GameState;
        try {
          state = fromDb(current);
        } catch {
          refusal = { message: 'The table’s in a muddle. Try again.', version: -1 };
          return undefined;
        }
        if (opts.expectedVersion !== undefined && state.version !== opts.expectedVersion) {
          refusal = { message: STALE_MESSAGE, version: state.version };
          return undefined;
        }
        const applied = applyMove(state, move);
        if (!applied.ok) {
          refusal = {
            message: applied.error.message,
            rule: applied.error.code,
            version: state.version,
          };
          return undefined;
        }
        if (applied.value.version !== state.version + 1) {
          throw new Error('applyMove must increase the version by exactly one.');
        }
        next = applied.value;
        return dbGame(applied.value, ctx.uid);
      },
      { applyLocally: false },
    );
    if (result.committed && next) return { ok: true, state: next };
  } catch {
    return { ok: false, code: 'STALE_OR_ILLEGAL', message: STALE_MESSAGE };
  }
  const r = refusal as { message: string; rule?: RuleErrorCode; version: number } | null;
  if (!r) return { ok: false, code: 'STALE_OR_ILLEGAL', message: STALE_MESSAGE };
  const stale =
    r.rule === undefined || (opts.seenVersion !== undefined && r.version !== opts.seenVersion);
  return stale
    ? { ok: false, code: 'STALE_OR_ILLEGAL', message: STALE_MESSAGE }
    : { ok: false, code: 'STALE_OR_ILLEGAL', message: r.message, rule: r.rule };
}

export interface StartGameOptions {
  /** Randomness for the deal and the first seat. Default: crypto. */
  rng?: Rng;
  /** The bots' rearrangement (supplied by src/bots via the drivers; net imports no bots). */
  botRearrange?: (p: PlayerState) => PlayerState;
}

export type StartResult =
  | { ok: true; gameNumber: number; firstSeat: SeatId }
  | { ok: false; reason: 'not-host' | 'too-few' | 'in-progress' | 'gone' };

/**
 * Host only: deals the next game (BUILD_PLAN.md §3.6). Seats marked left are removed first;
 * the first seat is random in game 1 and otherwise among the previous game's Shitheads who
 * are still seated. Writes the game at version 1, meta status "playing" and gameNumber + 1
 * in one atomic update.
 */
export async function startGame(
  ctx: NetContext,
  code: string,
  opts: StartGameOptions = {},
): Promise<StartResult> {
  const read = async <T>(path: string) => (await get(ref(ctx.db, roomPath(code, path)))).val() as T;
  const [meta, seats, rawGame] = await Promise.all([
    read<DbMeta | null>('meta'),
    read<DbSeats | null>('seats'),
    read<unknown>('game'),
  ]);
  if (!meta) return { ok: false, reason: 'gone' };
  if (meta.hostUid !== ctx.uid) return { ok: false, reason: 'not-host' };
  const previous = parseGame(rawGame);
  if (previous && previous.phase !== 'finished') return { ok: false, reason: 'in-progress' };

  const n = meta.gameNumber;
  // Make sure the last game is on the slate before moving on from it.
  let lastResult: DbResult | null = null;
  if (n > 0) {
    lastResult = await read<DbResult | null>(`results/${resultKey(n)}`);
    if (!lastResult && previous) {
      await recordResults(ctx, code, { gameNumber: n, state: previous, seats });
      lastResult = await read<DbResult | null>(`results/${resultKey(n)}`);
    }
  }

  const departed = SEAT_IDS.filter((s) => seats?.[s]?.left);
  const order = SEAT_IDS.filter((s) => seats?.[s] && !seats[s]?.left);
  if (order.length < MIN_PLAYERS) return { ok: false, reason: 'too-few' };

  const rng = opts.rng ?? cryptoRng();
  const firstSeat = chooseFirstSeat({
    order,
    previousShitheads: n > 0 ? survivingShitheads(lastResult, seats, order) : null,
    rng,
  });
  const botSeats = order.filter((s) => seats?.[s]?.kind === 'bot');
  const state = createGame({ order, firstSeat, rng, botSeats, botRearrange: opts.botRearrange });

  const updates: Record<string, unknown> = {
    game: dbGame(state, ctx.uid),
    'meta/status': 'playing',
    'meta/gameNumber': n + 1,
  };
  for (const seat of departed) updates[`seats/${seat}`] = null;
  await update(ref(ctx.db, roomPath(code)), updates);
  return { ok: true, gameNumber: n + 1, firstSeat };
}

export interface RecordInput {
  gameNumber: number;
  state: GameState;
  seats: DbSeats | null | undefined;
}

/**
 * Writes results/g{n} for a finished game (write-once: a second writer is refused by the
 * rules and ignored here), then sets meta status "finished" if game n is still the room's
 * game. Returns true if this call wrote the result.
 */
export async function recordResults(
  ctx: NetContext,
  code: string,
  { gameNumber, state, seats }: RecordInput,
): Promise<boolean> {
  if (state.phase !== 'finished' || gameNumber < 1) return false;
  const result = buildResult(state, seats, serverTimestamp() as unknown as number);
  let wrote = false;
  try {
    const tx = await runTransaction(
      ref(ctx.db, roomPath(code, `results/${resultKey(gameNumber)}`)),
      (current: unknown) => (current === null ? result : undefined),
      { applyLocally: false },
    );
    wrote = tx.committed;
  } catch {
    // Someone else wrote it first: write-once.
  }
  try {
    await runTransaction(
      ref(ctx.db, roomPath(code, 'meta')),
      (current: DbMeta | null) => {
        if (current === null) return current;
        if (current.gameNumber !== gameNumber || current.status !== 'playing') return undefined;
        return { ...current, status: 'finished' };
      },
      { applyLocally: false },
    );
  } catch {
    // The room went away, or another referee got there first.
  }
  return wrote;
}

/** Sets a seat's controller: "bot" for a takeover, "self" when its player reclaims it. */
export async function setController(
  ctx: NetContext,
  code: string,
  seat: SeatId,
  controller: 'self' | 'bot',
): Promise<void> {
  await update(ref(ctx.db, roomPath(code, `seats/${seat}`)), { controller });
}

/**
 * Hands your seat back to you whenever you are online and the landlord is playing it
 * (BUILD_PLAN.md §3.6: "on reconnect the player's client sets controller back to self").
 * A seat you have left stays with the landlord. Returns a function that stops watching.
 */
export function watchReclaim(ctx: NetContext, code: string): () => void {
  let seats: DbSeats | null = null;
  let presence: DbPresenceMap | null = null;
  let busy = false;
  const check = () => {
    if (busy || presence?.[ctx.uid]?.online !== true) return;
    const seat = SEAT_IDS.find(
      (id) => seats?.[id]?.kind === 'human' && seats[id]?.uid === ctx.uid && !seats[id]?.left,
    );
    if (!seat || seats?.[seat]?.controller !== 'bot') return;
    busy = true;
    setController(ctx, code, seat, 'self')
      .catch(() => undefined)
      .finally(() => {
        busy = false;
      });
  };
  return watchRoom(ctx.db, code, {
    seats: (v) => {
      seats = v;
      check();
    },
    presence: (v) => {
      presence = v;
      check();
    },
  });
}
