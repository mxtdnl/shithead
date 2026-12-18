// Plays the bot seats of a game (BUILD_PLAN.md §3.6, §3.7): watches a driver and,
// when a seat it controls has to act, thinks for a moment and submits the bot's move.

import { cryptoRng, type Rng, type SeatId } from '../engine';
import { botView, chooseMove } from '../bots';
import type { DriverSnapshot, GameDriver, SeatMeta, SubmitResult } from './GameDriver';

export interface BotRunnerOptions {
  /**
   * Think time before each move, in ms: a fixed number or a function called per
   * move. Default: 700–1200 ms at random. Tests pass 0.
   */
  thinkMs?: number | (() => number);
  /** Randomness for the bots' decisions and the default think time. Default: crypto. */
  rng?: Rng;
  /** Called when the driver refuses a bot's move for any reason but a stale version. */
  onError?: (result: Extract<SubmitResult, { ok: false }>, seat: SeatId) => void;
}

/** A seat the house bot plays: a bot's seat, or a player's seat it has taken over. */
export function isBotControlled(meta: SeatMeta | undefined): boolean {
  return meta?.kind === 'bot' || meta?.controller === 'bot';
}

/** The bot-controlled seat that has to act in this snapshot, if any. */
export function botSeatToAct(snapshot: DriverSnapshot): SeatId | null {
  const { state, seats } = snapshot;
  if (state.phase === 'play') return isBotControlled(seats[state.turn]) ? state.turn : null;
  if (state.phase === 'rearrange') {
    return state.order.find((s) => isBotControlled(seats[s]) && !state.players[s].ready) ?? null;
  }
  return null;
}

interface Pending {
  seat: SeatId;
  version: number;
  timer: ReturnType<typeof setTimeout>;
}

export class BotRunner {
  private readonly rng: Rng;
  private readonly thinkMs: () => number;
  private readonly onError: BotRunnerOptions['onError'];
  private readonly unsubscribe: () => void;
  private latest: DriverSnapshot | null = null;
  private pending: Pending | null = null;
  private disposed = false;

  constructor(
    private readonly driver: GameDriver,
    opts: BotRunnerOptions = {},
  ) {
    this.rng = opts.rng ?? cryptoRng();
    const think = opts.thinkMs;
    this.thinkMs =
      typeof think === 'function'
        ? think
        : typeof think === 'number'
          ? () => think
          : () => 700 + Math.floor(this.rng.next() * 501);
    this.onError = opts.onError;
    this.unsubscribe = driver.subscribe((snapshot) => this.observe(snapshot));
  }

  private observe(snapshot: DriverSnapshot) {
    if (this.disposed) return;
    this.latest = snapshot;
    const seat = botSeatToAct(snapshot);
    const version = snapshot.state.version;
    const p = this.pending;
    if (p && p.seat === seat && p.version === version) return; // already thinking about it
    if (p) clearTimeout(p.timer);
    this.pending = null;
    if (seat === null) return;
    const timer = setTimeout(() => void this.act(seat, version), Math.max(0, this.thinkMs()));
    this.pending = { seat, version, timer };
  }

  private async act(seat: SeatId, version: number) {
    this.pending = null;
    const snapshot = this.latest;
    // Only ever move for the version we observed, while the seat is still ours to play.
    if (this.disposed || !snapshot || snapshot.state.version !== version) return;
    if (botSeatToAct(snapshot) !== seat) return;
    const move = chooseMove(botView(snapshot.state, seat), this.rng);
    if (!move) return;
    const result = await this.driver.submit(move, { expectedVersion: version });
    if (
      !result.ok &&
      result.error.code !== 'STALE_OR_ILLEGAL' &&
      result.error.code !== 'DISPOSED'
    ) {
      this.onError?.(result, seat);
    }
  }

  /** Stops watching; a move being thought about is dropped. */
  dispose() {
    this.disposed = true;
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending = null;
    this.unsubscribe();
  }
}
