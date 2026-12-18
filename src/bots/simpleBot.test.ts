import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  applyMove,
  createGame,
  createRng,
  fullDeck,
  legalMoves,
  SEAT_IDS,
  type Card,
  type GameState,
  type Move,
  type Phase,
  type PlayerState,
  type Rng,
  type SeatId,
} from '../engine';
import { deepFreeze, player, playState } from '../engine/testUtils';
import {
  botLegalMoves,
  botView,
  chooseMove,
  chooseRearrange,
  preferredMove,
  type BotView,
  type SeatCounts,
} from './simpleBot';
import { playBotGame, playersFor, runSimulation } from './simulate';

/** An rng that returns the given values in turn, then 0.99. */
function seq(...values: number[]): Rng {
  let i = 0;
  return { next: () => (i < values.length ? (values[i++] as number) : 0.99) };
}

/** Never takes the random branch (first draw ≥ 0.1). */
const steady = () => seq(0.5);

const s0 = 's0' as const;

function prefer(state: GameState, rng: Rng = steady()): Move | null {
  return chooseMove(botView(state, state.turn), rng);
}

describe('chooseRearrange', () => {
  const p = (hand: Card[], up: Card[]): PlayerState => ({
    hand,
    up,
    down: ['4H', '5H', '6H'],
    ready: false,
  });

  it('puts the three highest-priority cards face up: 10, 2, 3, A, K, …', () => {
    const r = chooseRearrange(p(['TC', '4D', 'AS'], ['2H', '9C', '3D']));
    expect(new Set(r.up)).toEqual(new Set(['TC', '2H', '3D']));
    expect(new Set(r.hand)).toEqual(new Set(['4D', 'AS', '9C']));
    expect(r.down).toEqual(['4H', '5H', '6H']);
    expect(r.ready).toBe(false);
  });

  it('follows the priority order exactly', () => {
    const order: Card[] = [
      'TC',
      '2C',
      '3C',
      'AC',
      'KC',
      'QC',
      'JC',
      '9C',
      '8C',
      '7C',
      '6C',
      '5C',
      '4C',
    ];
    // Any three neighbours in the list: the first goes up before the next two below it.
    for (let i = 0; i + 5 < order.length; i++) {
      const six = order.slice(i, i + 6);
      const r = chooseRearrange(p(six.slice(3), six.slice(0, 3).reverse()));
      expect(new Set(r.up)).toEqual(new Set(six.slice(0, 3)));
      const r2 = chooseRearrange(p(six.slice(0, 3), six.slice(3)));
      expect(new Set(r2.up)).toEqual(new Set(six.slice(0, 3)));
    }
  });

  it('keeps cards in place when nothing better is in hand', () => {
    const before = p(['4C', '5D', '6S'], ['AS', 'KH', 'TD']);
    expect(chooseRearrange(before)).toEqual(before);
  });

  it('keeps upcards that stay face up in their slots', () => {
    const r = chooseRearrange(p(['TS', '5D', '6S'], ['4C', 'KH', 'AD']));
    expect(r.up).toEqual(['TS', 'KH', 'AD']);
    expect(r.hand).toEqual(['4C', '5D', '6S']);
  });

  it('does not mutate its input and is accepted by createGame', () => {
    const before = deepFreeze(p(['TC', '4D', 'AS'], ['2H', '9C', '3D']));
    expect(() => chooseRearrange(before)).not.toThrow();
    const g = createGame({
      order: ['s0', 's1'],
      firstSeat: 's0',
      rng: createRng(3),
      botSeats: ['s0', 's1'],
      botRearrange: chooseRearrange,
    });
    expect(g.phase).toBe('play');
  });
});

describe('chooseMove: play preferences (§3.7)', () => {
  it('1. completes a quartet on the pile', () => {
    const state = playState({
      pile: ['8C', '8D'],
      players: { s0: player(['5C', '8H', '8S', 'KD']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['8H', '8S'] });
  });

  it('1. completes a quartet of 3s over the card beneath', () => {
    const state = playState({
      pile: ['KC', '3C', '3D', '3H'],
      players: { s0: player(['3S', 'AD']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['3S'] });
  });

  it('1. plays four of a kind from hand at once', () => {
    const state = playState({
      pile: ['4H'],
      players: { s0: player(['5C', '9C', '9D', '9H', '9S']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['9C', '9D', '9H', '9S'] });
  });

  it('2. plays all cards of the lowest legal non-special rank', () => {
    const state = playState({
      pile: ['6C'],
      players: { s0: player(['4C', 'JD', '7S', '7H', '2C', 'TC', '3H']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['7S', '7H'] });
  });

  it('2. respects a 7 under a 3', () => {
    const state = playState({
      pile: ['7C', '3D'],
      players: { s0: player(['KD', '5S', '6H', '6D']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['5S'] });
  });

  it('2. plays from upcards once hand and stock are empty', () => {
    const state = playState({
      pile: ['9C'],
      players: { s0: player([], ['QH', 'QS', 'KC'], ['4C', '5C', '6C']) },
    });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['QH', 'QS'] });
  });

  it('3. with only specials: a 3, then a 2, then a 10 (one card)', () => {
    const pile: Card[] = ['AC'];
    const hand: Card[] = ['TC', '2C', '2D', '3H', '3S', '5C'];
    let state = playState({ pile, players: { s0: player(hand) } });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['3H'] });
    state = playState({ pile, players: { s0: player(['TC', '2C', '2D', '5C']) } });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['2C'] });
    state = playState({ pile, players: { s0: player(['TC', 'TD', '5C']) } });
    expect(prefer(state)).toEqual({ type: 'play', seat: s0, cards: ['TC'] });
  });

  it('3. plays a 10 first when the pile has 6 or more cards', () => {
    const hand: Card[] = ['TC', '2C', '3H', '4C'];
    const small: Card[] = ['4D', '5D', '6D', '8D', 'AD'];
    const big: Card[] = ['4D', '5D', '6D', '8D', 'QD', 'AD'];
    expect(prefer(playState({ pile: small, players: { s0: player(hand) } }))).toEqual({
      type: 'play',
      seat: s0,
      cards: ['3H'],
    });
    expect(prefer(playState({ pile: big, players: { s0: player(hand) } }))).toEqual({
      type: 'play',
      seat: s0,
      cards: ['TC'],
    });
  });

  it('4. picks up when nothing is legal', () => {
    const state = playState({ pile: ['AC'], players: { s0: player(['4C', 'KD']) } });
    expect(prefer(state)).toEqual({ type: 'pickup', seat: s0 });
  });

  it('5. chooses a random downcard slot', () => {
    const state = playState({
      pile: ['AC'],
      players: { s0: player([], [], ['4C', null, '6C']) },
    });
    // First draw: not random (0.5). Second draw picks among slots 0 and 2.
    expect(prefer(state, seq(0.5, 0.1))).toEqual({ type: 'playDown', seat: s0, slot: 0 });
    expect(prefer(state, seq(0.5, 0.9))).toEqual({ type: 'playDown', seat: s0, slot: 2 });
  });

  it('6. with probability 0.1 makes a random legal move instead', () => {
    const state = playState({
      pile: ['6C'],
      players: { s0: player(['4C', 'JD', '7S', '7H']) },
    });
    const moves = legalMoves(state, s0);
    // Below 0.1: random; the second draw indexes the legal moves.
    expect(prefer(state, seq(0.05, 0))).toEqual(moves[0]);
    expect(prefer(state, seq(0.0999, 0.999))).toEqual(moves[moves.length - 1]);
    // At 0.1 and above: the preferred move.
    expect(prefer(state, seq(0.1))).toEqual({ type: 'play', seat: s0, cards: ['7S', '7H'] });
  });

  it('6. the random branch fires about one time in ten', () => {
    const state = playState({
      pile: ['6C'],
      players: { s0: player(['4C', 'JD', '7S', '7H']) },
    });
    const preferred = preferredMove(botView(state, s0), legalMoves(state, s0), steady());
    const rng = createRng(99);
    let other = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      if (JSON.stringify(prefer(state, rng)) !== JSON.stringify(preferred)) other++;
    }
    // Random moves that happen to equal the preferred one are not counted.
    const moves = legalMoves(state, s0).length;
    const expected = 0.1 * (1 - 1 / moves);
    expect(other / n).toBeGreaterThan(expected - 0.01);
    expect(other / n).toBeLessThan(expected + 0.01);
  });

  it('makes no move when it is not its turn or the game is over', () => {
    const state = playState({ turn: 's1' });
    expect(chooseMove(botView(state, s0), steady())).toBeNull();
    const done = { ...playState({}), phase: 'finished' as Phase };
    expect(chooseMove(botView(done, s0), steady())).toBeNull();
  });

  it('in the rearrange phase swaps towards chooseRearrange, then readies', () => {
    let state = createGame({ order: ['s0', 's1'], firstSeat: 's0', rng: createRng(5) });
    const target = chooseRearrange(state.players.s0);
    for (let i = 0; i < 4; i++) {
      const move = chooseMove(botView(state, s0), steady());
      if (!move) throw new Error('no move');
      const r = applyMove(state, move);
      if (!r.ok) throw new Error(r.error.code);
      state = r.value;
      if (move.type === 'ready') break;
    }
    expect(state.players.s0.ready).toBe(true);
    expect(new Set(state.players.s0.up)).toEqual(new Set(target.up));
    expect(chooseMove(botView(state, s0), steady())).toBeNull();
  });
});

/** Every state of a few seeded bot games, with the seat to act. */
function sampleStates(games: number): GameState[] {
  const states: GameState[] = [];
  for (let i = 0; i < games; i++) {
    playBotGame({
      players: playersFor(i),
      seed: 1000 + i,
      maxMoves: 2000,
      onState: (s) => states.push(s),
    });
  }
  return states;
}

describe('legality', () => {
  const states = sampleStates(150);

  it('botLegalMoves matches engine.legalMoves from the bot view alone', () => {
    for (const state of states) {
      for (const seat of state.order) {
        expect(botLegalMoves(botView(state, seat))).toEqual(legalMoves(state, seat));
      }
    }
  });

  it('bots only ever choose moves present in legalMoves', () => {
    const rng = createRng(7);
    let checked = 0;
    for (const state of states) {
      const seat = state.turn;
      const offered = legalMoves(state, seat).map((m) => JSON.stringify(m));
      for (let k = 0; k < 5; k++) {
        const move = chooseMove(botView(state, seat), rng);
        if (state.phase !== 'play') {
          expect(move).toBeNull();
          continue;
        }
        expect(offered).toContain(JSON.stringify(move));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10_000);
  });
});

describe('BotView', () => {
  it('holds no opponent cards, stock cards or its own downcards (runtime)', () => {
    const strings = (value: unknown, out: string[] = []): string[] => {
      if (typeof value === 'string') out.push(value);
      else if (value && typeof value === 'object') {
        for (const v of Object.values(value)) strings(v, out);
      }
      return out;
    };
    for (const state of sampleStates(40)) {
      for (const seat of state.order) {
        const view = botView(state, seat);
        const hidden = new Set<string>(state.stock);
        for (const other of state.order) {
          const p = state.players[other];
          p.down.forEach((c) => c && hidden.add(c));
          if (other !== seat) [...p.hand, ...p.up].forEach((c) => hidden.add(c));
        }
        const seen = strings(view);
        expect(seen.filter((s) => hidden.has(s))).toEqual([]);
        // Every card it does see is its own or on the pile.
        const allowed = new Set<string>([
          ...state.pile,
          ...state.players[seat].hand,
          ...state.players[seat].up,
        ]);
        const cards = new Set<string>(fullDeck());
        expect(seen.filter((s) => cards.has(s) && !allowed.has(s))).toEqual([]);
      }
    }
  });

  it('has only public fields (type level)', () => {
    expectTypeOf<keyof BotView>().toEqualTypeOf<
      | 'seat'
      | 'phase'
      | 'order'
      | 'turn'
      | 'pile'
      | 'stockCount'
      | 'hand'
      | 'up'
      | 'down'
      | 'ready'
      | 'counts'
    >();
    expectTypeOf<BotView['down']>().toEqualTypeOf<readonly [boolean, boolean, boolean]>();
    expectTypeOf<BotView['stockCount']>().toEqualTypeOf<number>();
    expectTypeOf<BotView['counts']>().toEqualTypeOf<
      Readonly<Partial<Record<SeatId, SeatCounts>>>
    >();
    expectTypeOf<SeatCounts>().toEqualTypeOf<{
      readonly hand: number;
      readonly up: number;
      readonly down: number;
    }>();
    // The strategy cannot be handed the full game state (compile-time check only).
    const misuse = (state: GameState) =>
      // @ts-expect-error GameState is not a BotView
      chooseMove(state, steady());
    expectTypeOf(misuse).toBeFunction();
  });
});

describe('simulation', () => {
  it('2,000 seeded bot-only games (2–5 players) all finish within 2,000 moves, invariants intact', () => {
    const DECK = new Set<string>(fullDeck());
    const fail = (msg: string, state: GameState) => {
      throw new Error(`${msg}: ${JSON.stringify(state)}`);
    };
    const check = (state: GameState) => {
      const cards: Card[] = [...state.stock, ...state.pile];
      for (const seat of state.order) {
        const p = state.players[seat];
        cards.push(...p.hand, ...p.up, ...p.down.filter((c): c is Card => c !== null));
        if (p.down.length !== 3) fail('three downcard slots', state);
        if (p.hand.length < 3 && state.stock.length > 0 && state.phase === 'play') {
          // Every play draws back up to three while the stock lasts.
          fail('a hand below three with stock left', state);
        }
      }
      if (cards.length + state.burnedCount !== 52) fail('52 cards are conserved', state);
      if (new Set(cards).size !== cards.length) fail('no duplicate cards', state);
      if (!cards.every((c) => DECK.has(c))) fail('only real cards', state);
      if (!state.order.includes(state.turn)) fail('turn is a seat in order', state);
      if (state.phase === 'finished') {
        const w = state.winner;
        if (!w) return fail('a finished game has a winner', state);
        const p = state.players[w];
        if (p.hand.length + p.up.length + p.down.filter(Boolean).length !== 0) {
          fail('the winner has no cards', state);
        }
      } else if (state.winner !== null) fail('no winner before the end', state);
    };
    const unfinished: number[] = [];
    const sizes = new Set<number>();
    const summary = runSimulation({
      games: 2000,
      baseSeed: 20_000,
      maxMoves: 2000,
      onState: check,
      onGame: (g) => {
        sizes.add(g.players);
        if (!g.finished) unfinished.push(g.seed);
      },
    });
    expect(unfinished).toEqual([]);
    expect(summary.finished).toBe(2000);
    expect(summary.maxMoves).toBeLessThanOrEqual(2000);
    expect([...sizes].sort()).toEqual([2, 3, 4, 5]);
    expect(SEAT_IDS.length).toBe(5);
  });
});
