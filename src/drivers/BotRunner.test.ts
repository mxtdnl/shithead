import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyMove,
  createGame,
  createRng,
  type GameState,
  type Move,
  type SeatId,
} from '../engine';
import { chooseRearrange } from '../bots';
import { BotRunner, botSeatToAct } from './BotRunner';
import type {
  DriverListener,
  DriverSnapshot,
  GameDriver,
  SeatMeta,
  SubmitOptions,
  SubmitResult,
} from './GameDriver';
import { LocalDriver } from './LocalDriver';

const human = (name: string): SeatMeta => ({
  name,
  kind: 'human',
  presence: 'online',
  controller: 'self',
});
const bot = (name: string): SeatMeta => ({
  name,
  kind: 'bot',
  presence: 'online',
  controller: 'bot',
});

/** A driver whose state and seat metadata the test sets directly. */
class FakeDriver implements GameDriver {
  listeners = new Set<DriverListener>();
  submitted: { move: Move; opts?: SubmitOptions }[] = [];
  constructor(public snap: DriverSnapshot) {}
  subscribe(l: DriverListener) {
    this.listeners.add(l);
    l(this.snap);
    return () => void this.listeners.delete(l);
  }
  set(snap: DriverSnapshot) {
    this.snap = snap;
    for (const l of this.listeners) l(snap);
  }
  async submit(move: Move, opts?: SubmitOptions): Promise<SubmitResult> {
    this.submitted.push({ move, opts });
    if (opts?.expectedVersion !== undefined && opts.expectedVersion !== this.snap.state.version) {
      return { ok: false, error: { code: 'STALE_OR_ILLEGAL', message: 'stale' } };
    }
    const r = applyMove(this.snap.state, move);
    if (!r.ok) return r;
    this.set({ ...this.snap, state: r.value });
    return { ok: true, value: undefined };
  }
  dispose() {
    this.listeners.clear();
  }
}

function untilFinished(driver: GameDriver): Promise<GameState> {
  return new Promise((resolve) => {
    const off = driver.subscribe((s) => {
      if (s.state.phase === 'finished') {
        queueMicrotask(() => off());
        resolve(s.state);
      }
    });
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('botSeatToAct', () => {
  it('is the turn seat in play when a bot plays it, and the first unready bot seat in rearrange', () => {
    const state = createGame({ order: ['s0', 's1', 's2'], firstSeat: 's1', rng: createRng(1) });
    const seats = {
      s0: human('Sam'),
      s1: bot('Reg'),
      s2: { ...human('Jo'), controller: 'bot' as const },
    };
    const snap = { state, seats, viewerSeat: 's0' as SeatId };
    expect(botSeatToAct(snap)).toBe('s1');
    const play = { ...state, phase: 'play' as const };
    expect(botSeatToAct({ ...snap, state: { ...play, turn: 's2' } })).toBe('s2');
    expect(botSeatToAct({ ...snap, state: { ...play, turn: 's0' } })).toBeNull();
    expect(botSeatToAct({ ...snap, state: { ...play, phase: 'finished' } })).toBeNull();
  });
});

describe('BotRunner', () => {
  it('plays an all-bot local game to the end', async () => {
    const driver = new LocalDriver({
      seats: [1, 2, 3, 4].map((i) => ({ name: `Bot ${i}`, kind: 'bot' as const })),
      seed: 11,
    });
    expect(driver.value.state.phase).toBe('play');
    const done = untilFinished(driver);
    const runner = new BotRunner(driver, { thinkMs: 0, rng: createRng(2) });
    const state = await done;
    expect(state.winner).not.toBeNull();
    runner.dispose();
  });

  it('waits for the human and plays only the bot seats', async () => {
    vi.useFakeTimers();
    const driver = new LocalDriver({
      seats: [{ name: 'Sam' }, { name: 'Reg', kind: 'bot' }],
      seed: 4,
      firstSeat: 1,
    });
    const submit = vi.spyOn(driver, 'submit');
    const runner = new BotRunner(driver, { thinkMs: 1000, rng: createRng(3) });
    // Rearrange: the bot is already ready; the human is not, so nothing happens.
    await vi.advanceTimersByTimeAsync(5000);
    expect(submit).not.toHaveBeenCalled();
    await driver.submit({ type: 'ready', seat: 's0' });
    submit.mockClear();
    expect(driver.value.state.turn).toBe('s1');
    // The bot thinks for the delay, then moves once.
    await vi.advanceTimersByTimeAsync(999);
    expect(submit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0].seat).toBe('s1');
    expect(submit.mock.calls[0]?.[1]).toEqual({ expectedVersion: 2 });
    runner.dispose();
  });

  it('defaults to a 700–1200 ms think', () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(globalThis, 'setTimeout');
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const driver = new LocalDriver({
        seats: [
          { name: 'Reg', kind: 'bot' },
          { name: 'Dot', kind: 'bot' },
        ],
        seed,
      });
      new BotRunner(driver, { rng: createRng(seed) }).dispose();
    }
    const delays = spy.mock.calls.map((c) => c[1] as number);
    expect(delays).toHaveLength(8);
    for (const d of delays) {
      expect(d).toBeGreaterThanOrEqual(700);
      expect(d).toBeLessThanOrEqual(1200);
    }
  });

  it('plays a seat taken over by the bot, rearrange included', async () => {
    const state = createGame({ order: ['s0', 's1'], firstSeat: 's0', rng: createRng(8) });
    const driver = new FakeDriver({
      state,
      seats: { s0: { ...human('Sam'), presence: 'offline', controller: 'bot' }, s1: human('Jo') },
      viewerSeat: 's1',
    });
    const runner = new BotRunner(driver, { thinkMs: 0, rng: createRng(1) });
    await vi.waitFor(() => expect(driver.snap.state.players.s0.ready).toBe(true));
    expect(new Set(driver.snap.state.players.s0.up)).toEqual(
      new Set(chooseRearrange(state.players.s0).up),
    );
    expect(driver.snap.state.phase).toBe('rearrange');
    // Jo readies; s0 goes first and the bot plays for Sam.
    await driver.submit({ type: 'ready', seat: 's1' });
    await vi.waitFor(() => expect(driver.snap.state.turn).toBe('s1'));
    expect(driver.submitted.every((s) => s.move.seat === 's0' || s.opts === undefined)).toBe(true);
    // Sam comes back: the bot stops.
    driver.set({ ...driver.snap, seats: { ...driver.snap.seats, s0: human('Sam') } });
    runner.dispose();
  });

  it('never submits for a version it did not observe', async () => {
    vi.useFakeTimers();
    const state = {
      ...createGame({
        order: ['s0', 's1'],
        firstSeat: 's0',
        rng: createRng(8),
        botSeats: ['s0', 's1'],
        botRearrange: chooseRearrange,
      }),
    };
    const seats = { s0: bot('Reg'), s1: human('Jo') };
    const driver = new FakeDriver({ state, seats, viewerSeat: 's1' });
    const runner = new BotRunner(driver, { thinkMs: 1000, rng: createRng(1) });
    expect(state.turn).toBe('s0');

    // The state moves on mid-think (another client's write): the move is dropped
    // and the bot thinks again about the new version.
    await vi.advanceTimersByTimeAsync(500);
    const newer = { ...state, version: state.version + 5 };
    driver.set({ ...driver.snap, state: newer });
    await vi.advanceTimersByTimeAsync(600);
    expect(driver.submitted).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(400);
    expect(driver.submitted).toHaveLength(1);
    expect(driver.submitted[0]?.opts).toEqual({ expectedVersion: newer.version });

    // The turn passes away mid-think: nothing is submitted.
    const before = driver.submitted.length;
    const mine = { ...driver.snap.state, turn: 's0' as SeatId, version: 100 };
    driver.set({ ...driver.snap, state: mine });
    await vi.advanceTimersByTimeAsync(300);
    driver.set({ ...driver.snap, state: { ...mine, turn: 's1', version: 101 } });
    await vi.advanceTimersByTimeAsync(5000);
    expect(driver.submitted).toHaveLength(before);
    runner.dispose();
  });

  it('a stale version is refused by the driver, and the runner reports nothing', async () => {
    const driver = new LocalDriver({
      seats: [
        { name: 'Reg', kind: 'bot' },
        { name: 'Dot', kind: 'bot' },
      ],
      seed: 3,
    });
    const v = driver.value.state.version;
    expect(await driver.submit({ type: 'pickup', seat: 's0' }, { expectedVersion: v - 1 })).toEqual(
      {
        ok: false,
        error: { code: 'STALE_OR_ILLEGAL', message: 'The game moved on before that move.' },
      },
    );
    expect(driver.value.state.version).toBe(v);
  });

  it('stops when disposed', async () => {
    vi.useFakeTimers();
    const driver = new LocalDriver({
      seats: [
        { name: 'Reg', kind: 'bot' },
        { name: 'Dot', kind: 'bot' },
      ],
      seed: 3,
    });
    const submit = vi.spyOn(driver, 'submit');
    const runner = new BotRunner(driver, { thinkMs: 100 });
    runner.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(submit).not.toHaveBeenCalled();
  });
});
