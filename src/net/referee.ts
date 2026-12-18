// Referee duties (BUILD_PLAN.md §3.6): the one client that roles.referee picks runs the bots,
// hands a disconnected player's seat to the landlord after TAKEOVER_MS, migrates the host,
// and writes results/g{n} when a game finishes. Every write is a versioned transaction,
// write-once or idempotent, so two clients briefly both acting as referee cannot corrupt state.

import type { Database } from 'firebase/database';
import type { GameState } from '../engine';
import { recordResults, setController, watchRoom } from './game';
import { serverNow, watchServerTime } from './presence';
import { hostMigration, msUntilTakeover, referee, TAKEOVER_MS } from './roles';
import { setHost, type NetContext } from './rooms';
import type { DbMeta, DbPresenceMap, DbSeats } from './types';

export interface RefereeOptions {
  ctx: NetContext;
  code: string;
  /** Offline time before a takeover or host migration. Default TAKEOVER_MS (60 s). */
  takeoverMs?: number;
  /**
   * Starts playing the bot-controlled seats and returns a function that stops. Injected by
   * the caller (a BotRunner on the room's driver): src/net imports no drivers or bots.
   */
  runBots?: () => () => void;
  /** How often to re-check timers while someone is away. Default 500 ms. */
  tickMs?: number;
  /** The server's clock. Default: local time plus .info/serverTimeOffset. */
  now?: (db: Database) => number;
  /** Tests only: decide refereeship differently (e.g. two clients who both think they are). */
  isReferee?: (seats: DbSeats | null, presence: DbPresenceMap | null, uid: string) => boolean;
  /** Called with the duties this client holds whenever that changes. */
  onDuty?: (active: boolean) => void;
}

/** Watches the room and performs the referee's duties while this client is the referee. */
export function startReferee(opts: RefereeOptions): () => void {
  const { ctx, code } = opts;
  const takeoverMs = opts.takeoverMs ?? TAKEOVER_MS;
  const now = opts.now ?? ((db: Database) => serverNow(db));
  const decide =
    opts.isReferee ??
    ((seats: DbSeats | null, presence: DbPresenceMap | null, uid: string) =>
      referee(seats, presence) === uid);
  watchServerTime(ctx.db);

  let meta: DbMeta | null = null;
  let seats: DbSeats | null = null;
  let presence: DbPresenceMap | null = null;
  let game: GameState | null = null;
  let loaded = { meta: false, seats: false, presence: false, game: false };
  let stopBots: (() => void) | null = null;
  let active = false;
  let stopped = false;
  const inFlight = new Set<string>();

  const once = (key: string, task: () => Promise<unknown>) => {
    if (inFlight.has(key)) return;
    inFlight.add(key);
    task()
      .catch(() => undefined)
      .finally(() => inFlight.delete(key));
  };

  const setActive = (next: boolean) => {
    if (next === active) return;
    active = next;
    if (next) {
      stopBots = opts.runBots?.() ?? null;
    } else {
      stopBots?.();
      stopBots = null;
    }
    opts.onDuty?.(next);
  };

  const evaluate = () => {
    if (stopped) return;
    if (!loaded.meta || !loaded.seats || !loaded.presence || !loaded.game) return;
    setActive(meta !== null && decide(seats, presence, ctx.uid));
    if (!active || !meta) return;
    const t = now(ctx.db);

    // Host migration: take over from a host who has been away too long.
    const heir = hostMigration(meta, seats, presence, t, takeoverMs);
    if (heir === ctx.uid) once('host', () => setHost(ctx, code, ctx.uid));

    if (meta.status !== 'playing' || !game) return;

    // Game end: put the result on the slate and mark the room finished.
    if (game.phase === 'finished') {
      const gameNumber = meta.gameNumber;
      const state = game;
      const snapshot = seats;
      once(`results:${gameNumber}`, () =>
        recordResults(ctx, code, { gameNumber, state, seats: snapshot }),
      );
      return;
    }

    // Disconnect takeover: the landlord plays a seat left empty for takeoverMs.
    for (const seat of game.order) {
      const s = seats?.[seat];
      if (!s || s.kind !== 'human' || !s.uid || s.left || s.controller === 'bot') continue;
      if (msUntilTakeover(presence, s.uid, t, takeoverMs) === 0) {
        once(`takeover:${seat}`, () => setController(ctx, code, seat, 'bot'));
      }
    }
  };

  const unwatch = watchRoom(ctx.db, code, {
    meta: (v) => {
      meta = v;
      loaded = { ...loaded, meta: true };
      evaluate();
    },
    seats: (v) => {
      seats = v;
      loaded = { ...loaded, seats: true };
      evaluate();
    },
    presence: (v) => {
      presence = v;
      loaded = { ...loaded, presence: true };
      evaluate();
    },
    game: (v) => {
      game = v;
      loaded = { ...loaded, game: true };
      evaluate();
    },
  });
  const timer = setInterval(evaluate, opts.tickMs ?? 500);

  return () => {
    stopped = true;
    clearInterval(timer);
    unwatch();
    setActive(false);
  };
}
