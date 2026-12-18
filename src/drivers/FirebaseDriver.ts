// A GameDriver backed by the Realtime Database (BUILD_PLAN.md §3.6): follows the room's game,
// seats, presence and meta, and submits moves as versioned transactions.

import { SEAT_IDS, type GameState, type Move, type Rng, type SeatId } from '../engine';
import { chooseRearrange } from '../bots';
// Specific modules rather than '../net', which also initialises the app from Vite's env.
import { startGame, submitMove, watchRoom, type StartResult } from '../net/game';
import { serverNow, watchServerTime } from '../net/presence';
import { msUntilTakeover, TAKEOVER_MS } from '../net/roles';
import type { NetContext } from '../net/rooms';
import type { DbMeta, DbPresenceMap, DbSeat, DbSeats } from '../net/types';
import type {
  DriverListener,
  DriverSnapshot,
  GameDriver,
  SeatMeta,
  SubmitOptions,
  SubmitResult,
} from './GameDriver';

export interface FirebaseDriverOptions {
  ctx: NetContext;
  code: string;
  /** Offline time before the landlord steps in, for the seat countdown. Default 60 s. */
  takeoverMs?: number;
  /** The server's clock. Default: local time plus .info/serverTimeOffset. */
  now?: () => number;
  /** How often the away countdown ticks. Default 1 s. */
  tickMs?: number;
  /**
   * Start listening at once (default). React screens pass false and call start() from an
   * effect, so that a remount can stop and start again.
   */
  autoStart?: boolean;
}

/** What the room looks like right now, beyond the game itself. */
export interface RoomInfo {
  meta: DbMeta | null;
  seats: DbSeats;
  presence: DbPresenceMap;
}

/** Plays one room's games over the network. Any seat may submit (the referee plays bots). */
export class FirebaseDriver implements GameDriver {
  private readonly ctx: NetContext;
  private readonly code: string;
  private readonly takeoverMs: number;
  private readonly now: () => number;
  private readonly listeners = new Set<DriverListener>();
  private readonly tickMs: number;
  private running: (() => void) | null = null;
  private state: GameState | null = null;
  private meta: DbMeta | null = null;
  private seats: DbSeats = {};
  private presence: DbPresenceMap = {};
  /** Names stay on the table after a seat empties at the end of a game. */
  private readonly known: Partial<Record<SeatId, DbSeat>> = {};
  private current: DriverSnapshot | null = null;
  private disposed = false;

  constructor(opts: FirebaseDriverOptions) {
    this.ctx = opts.ctx;
    this.code = opts.code;
    this.takeoverMs = opts.takeoverMs ?? TAKEOVER_MS;
    this.tickMs = opts.tickMs ?? 1_000;
    watchServerTime(opts.ctx.db);
    this.now = opts.now ?? (() => serverNow(opts.ctx.db));
    if (opts.autoStart !== false) this.start();
  }

  /** Starts following the room (idempotent). Returns a function that stops, reversibly. */
  start(): () => void {
    if (this.disposed) return () => {};
    if (this.running) return this.running;
    const { db } = this.ctx;
    const unwatch = watchRoom(db, this.code, {
      game: (game) => {
        this.state = game;
        this.emit();
      },
      seats: (seats) => {
        this.seats = seats ?? {};
        for (const id of SEAT_IDS) {
          const s = this.seats[id];
          if (s) this.known[id] = s;
        }
        this.emit();
      },
      presence: (presence) => {
        this.presence = presence ?? {};
        this.emit();
      },
      meta: (meta) => {
        this.meta = meta;
        this.emit();
      },
    });
    // Re-draw the away countdown while anyone is outside.
    const timer = setInterval(() => {
      if (this.anyoneAway()) this.emit();
    }, this.tickMs);
    const stop = () => {
      clearInterval(timer);
      unwatch();
      if (this.running === stop) this.running = null;
    };
    this.running = stop;
    return stop;
  }

  /** The room around the game: meta, seats and presence. */
  get room(): RoomInfo {
    return { meta: this.meta, seats: this.seats, presence: this.presence };
  }

  /** The latest snapshot, or null before the game has loaded (or when there is none). */
  get value(): DriverSnapshot | null {
    return this.current;
  }

  private viewerSeat(state: GameState): SeatId | null {
    const mine = SEAT_IDS.find(
      (id) => this.known[id]?.kind === 'human' && this.known[id]?.uid === this.ctx.uid,
    );
    return mine && state.order.includes(mine) ? mine : null;
  }

  private seatMeta(seat: SeatId, t: number): SeatMeta {
    const s = this.seats[seat] ?? this.known[seat];
    if (!s) return { name: seat, kind: 'human', presence: 'offline', controller: 'self' };
    if (s.kind === 'bot') {
      return { name: s.name, kind: 'bot', presence: 'online', controller: 'bot' };
    }
    const online = !!s.uid && this.presence[s.uid]?.online === true;
    const controller = s.controller === 'bot' || s.left ? 'bot' : 'self';
    const meta: SeatMeta = {
      name: s.name,
      kind: 'human',
      presence: online ? 'online' : 'offline',
      controller,
    };
    if (!online && controller === 'self' && s.uid) {
      const ms = msUntilTakeover(this.presence, s.uid, t, this.takeoverMs);
      if (Number.isFinite(ms)) {
        meta.awaySecondsLeft = Math.ceil(ms / 1000);
        meta.awayGraceSeconds = Math.ceil(this.takeoverMs / 1000);
      }
    }
    return meta;
  }

  private anyoneAway(): boolean {
    const order = this.state?.order ?? [];
    return order.some((seat) => {
      const s = this.seats[seat];
      return (
        s?.kind === 'human' &&
        !!s.uid &&
        !s.left &&
        s.controller !== 'bot' &&
        this.presence[s.uid]?.online !== true
      );
    });
  }

  private emit() {
    if (this.disposed) return;
    const state = this.state;
    if (!state) {
      this.current = null;
      return;
    }
    // Someone not dealt into this game (they joined after it) watches from the first seat;
    // the screens show them the lobby instead, but the referee's bots still see the game.
    const viewer = this.viewerSeat(state) ?? state.order[0] ?? 's0';
    const t = this.now();
    const seats: Partial<Record<SeatId, SeatMeta>> = {};
    for (const seat of state.order) seats[seat] = this.seatMeta(seat, t);
    this.current = { state, seats, viewerSeat: viewer };
    for (const listener of [...this.listeners]) listener(this.current);
  }

  subscribe(listener: DriverListener): () => void {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    if (this.current) listener(this.current);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async submit(move: Move, opts: SubmitOptions = {}): Promise<SubmitResult> {
    if (this.disposed) {
      return { ok: false, error: { code: 'DISPOSED', message: 'This game has ended.' } };
    }
    const result = await submitMove(this.ctx, this.code, move, {
      expectedVersion: opts.expectedVersion,
      seenVersion: this.state?.version,
    });
    if (result.ok) return { ok: true, value: undefined };
    return { ok: false, error: { code: result.code, message: result.message } };
  }

  dispose() {
    this.running?.();
    this.disposed = true;
    this.listeners.clear();
  }
}

export interface StartLiveGameOptions {
  /** Seeded deals (emulator builds); default crypto randomness. */
  rng?: Rng;
}

/** Host: deals the room's next game, with the house bots' table cards set out. */
export function startLiveGame(
  ctx: NetContext,
  code: string,
  opts: StartLiveGameOptions = {},
): Promise<StartResult> {
  return startGame(ctx, code, { rng: opts.rng, botRearrange: chooseRearrange });
}
