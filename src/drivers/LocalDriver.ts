// A GameDriver that runs the engine in memory: no network (BUILD_PLAN.md §5, Session 6).

import {
  applyMove,
  createGame,
  createRng,
  cryptoRng,
  randomInt,
  SEAT_IDS,
  type GameState,
  type Move,
  type Rng,
  type SeatId,
} from '../engine';
import { chooseRearrange } from '../bots';
import type {
  DriverListener,
  DriverSnapshot,
  GameDriver,
  SeatMeta,
  SubmitOptions,
  SubmitResult,
} from './GameDriver';

export interface LocalSeat {
  name: string;
  kind?: SeatMeta['kind'];
}

export interface LocalDriverOptions {
  /** One entry per seat, in clockwise order (2–5). Seats are s0, s1, … */
  seats: readonly LocalSeat[];
  /** Index of the seat this client plays. Default 0. */
  viewer?: number;
  /** Seeded deals for tests and the dev table; otherwise crypto randomness. */
  seed?: number;
  /** Or an rng of your own (wins over `seed`). */
  rng?: Rng;
  /** Index of the seat that goes first; random when left out. */
  firstSeat?: number;
}

/** Runs one game in memory. Every seat may submit moves (hot seat / dev table). */
export class LocalDriver implements GameDriver {
  readonly rng: Rng;
  private state: GameState;
  private readonly seats: Partial<Record<SeatId, SeatMeta>>;
  private viewer: SeatId;
  private readonly listeners = new Set<DriverListener>();
  private disposed = false;
  private current: DriverSnapshot;

  constructor(opts: LocalDriverOptions) {
    const n = opts.seats.length;
    if (n < 2 || n > 5) throw new RangeError(`A local game needs 2–5 seats, got ${n}.`);
    this.rng = opts.rng ?? (opts.seed !== undefined ? createRng(opts.seed) : cryptoRng());
    const order = SEAT_IDS.slice(0, n);
    this.seats = {};
    opts.seats.forEach((seat, i) => {
      this.seats[order[i] as SeatId] = {
        name: seat.name,
        kind: seat.kind ?? 'human',
        presence: 'online',
        controller: seat.kind === 'bot' ? 'bot' : 'self',
      };
    });
    const first = opts.firstSeat ?? randomInt(this.rng, n);
    this.viewer = order[opts.viewer ?? 0] ?? 's0';
    this.state = createGame({
      order,
      firstSeat: order[first] ?? 's0',
      rng: this.rng,
      botSeats: order.filter((s) => this.seats[s]?.kind === 'bot'),
      botRearrange: chooseRearrange,
    });
    this.current = this.snapshot();
  }

  private snapshot(): DriverSnapshot {
    return { state: this.state, seats: { ...this.seats }, viewerSeat: this.viewer };
  }

  private emit() {
    this.current = this.snapshot();
    for (const listener of [...this.listeners]) listener(this.current);
  }

  /** The latest snapshot. */
  get value(): DriverSnapshot {
    return this.current;
  }

  subscribe(listener: DriverListener): () => void {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    listener(this.current);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async submit(move: Move, opts: SubmitOptions = {}): Promise<SubmitResult> {
    if (this.disposed) {
      return { ok: false, error: { code: 'DISPOSED', message: 'This game has ended.' } };
    }
    if (opts.expectedVersion !== undefined && opts.expectedVersion !== this.state.version) {
      return {
        ok: false,
        error: { code: 'STALE_OR_ILLEGAL', message: 'The game moved on before that move.' },
      };
    }
    const result = applyMove(this.state, move);
    if (!result.ok) return result;
    this.state = result.value;
    this.emit();
    return { ok: true, value: undefined };
  }

  /** Dev table only: look at the table from another chair. */
  setViewerSeat(seat: SeatId) {
    if (this.disposed || seat === this.viewer || !this.state.order.includes(seat)) return;
    this.viewer = seat;
    this.emit();
  }

  dispose() {
    this.disposed = true;
    this.listeners.clear();
  }
}
