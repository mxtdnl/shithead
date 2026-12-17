import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fullDeck, SEAT_IDS, type Card, type SeatId } from './cards';
import { applyMove, cardCounts, createGame, currentSource, shitheads } from './game';
import { legalMoves } from './legal';
import { createRng } from './rng';
import { fromDb, toDb } from './serialise';
import { deepFreeze, simulateRtdb } from './testUtils';
import type { GameState, Move } from './types';

const MAX_MOVES = 400;

function allCards(state: GameState): Card[] {
  const cards: Card[] = [...state.stock, ...state.pile];
  for (const seat of state.order) {
    const p = state.players[seat];
    cards.push(...p.hand, ...p.up, ...p.down.filter((c): c is Card => c !== null));
  }
  return cards;
}

/** Cheap assertion for hot loops (vitest's expect is slow across thousands of states). */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** Exact equality, with expect's diff only on failure. */
function same(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) expect(actual).toEqual(expected);
}

const DECK = new Set(fullDeck());

function checkInvariants(state: GameState): void {
  const cards = allCards(state);
  check(cards.length + state.burnedCount === 52, '52 cards are conserved');
  check(new Set(cards).size === cards.length, 'no duplicate cards');
  check(
    cards.every((c) => DECK.has(c)),
    'every card is a real card',
  );
  check(state.order.includes(state.turn), 'turn is a seat in order');
  same(Object.keys(state.players).sort(), [...state.order].sort());
  check(
    state.order.every((seat) => state.players[seat].down.length === 3),
    'three downcard slots',
  );
  same(fromDb(toDb(state)), state);
  same(fromDb(simulateRtdb(toDb(state))), state);
  if (state.phase === 'finished') {
    check(state.winner !== null, 'a finished game has a winner');
    check(cardCounts(state)[state.winner as SeatId] === 0, 'the winner has no cards');
    check(shitheads(state).length > 0, 'a finished game has a Shithead');
  } else {
    check(state.winner === null, 'no winner before the end');
  }
}

/** Every move legalMoves offers is accepted, and single-card alternatives it omits are rejected. */
function checkLegalMoves(state: GameState, seat: SeatId, moves: Move[]): void {
  for (const move of moves) {
    const result = applyMove(state, move);
    if (!result.ok)
      throw new Error(`legalMoves offered ${JSON.stringify(move)}: ${result.error.code}`);
  }
  const offered = new Set(moves.map((m) => JSON.stringify(m)));
  const p = state.players[seat];
  const candidates: Move[] = [
    ...[...p.hand, ...p.up].map((c): Move => ({ type: 'play', seat, cards: [c] })),
    ...([0, 1, 2] as const).map((slot): Move => ({ type: 'playDown', seat, slot })),
    { type: 'pickup', seat },
  ];
  for (const move of candidates) {
    if (!offered.has(JSON.stringify(move))) {
      check(!applyMove(state, move).ok, `legalMoves omitted ${JSON.stringify(move)}`);
    }
  }
}

/** Plays a game from a seed, choosing each move from legalMoves with `choices`. */
function playOut(seed: number, players: number, choices: number[]): GameState[] {
  const order = SEAT_IDS.slice(0, players);
  const rng = createRng(seed);
  const firstSeat = order[seed % players] as SeatId;
  let state = deepFreeze(createGame({ order: [...order], firstSeat, rng }));
  const states = [state];
  for (let i = 0; i < MAX_MOVES && state.phase !== 'finished'; i++) {
    const choice = choices[i % choices.length] as number;
    let seat: SeatId;
    if (state.phase === 'rearrange') {
      const waiting = order.filter((s) => !state.players[s].ready);
      seat = waiting[choice % waiting.length] as SeatId;
    } else {
      seat = state.turn;
      for (const other of order) {
        if (other !== seat)
          check(legalMoves(state, other).length === 0, 'only the turn seat may move');
      }
    }
    const moves = legalMoves(state, seat);
    check(moves.length > 0, `${seat} has a legal move`);
    checkLegalMoves(state, seat, moves);
    // Prefer playing (or readying) to picking up (or swapping) so that games finish.
    const preferred = moves.filter((m) =>
      state.phase === 'rearrange' ? m.type === 'ready' : m.type !== 'pickup',
    );
    const pool = preferred.length > 0 && choice % 4 !== 0 ? preferred : moves;
    const move = pool[Math.floor(choice / 4) % pool.length] as Move;

    const before = structuredClone(state);
    const result = applyMove(state, move);
    if (!result.ok) throw new Error(`Rejected ${JSON.stringify(move)}: ${result.error.code}`);
    same(state, before);
    check(result.value.version > state.version, 'version strictly increases');
    state = deepFreeze(result.value);
    states.push(state);
  }
  return states;
}

const gameArb = fc.record({
  seed: fc.integer({ min: 0, max: 2 ** 31 - 1 }),
  players: fc.integer({ min: 2, max: 5 }),
  choices: fc.array(fc.nat({ max: 1000 }), { minLength: 1, maxLength: 64 }),
});

describe('property: random legal games', () => {
  it('invariants hold after every move, the turn seat always has a move, and states round-trip through the database', () => {
    let finishedGames = 0;
    fc.assert(
      fc.property(gameArb, ({ seed, players, choices }) => {
        const states = playOut(seed, players, choices);
        for (const state of states) {
          checkInvariants(state);
          if (state.phase !== 'play') continue;
          check(legalMoves(state, state.turn).length > 0, 'the turn seat has a move');
          for (const seat of state.order) {
            const p = state.players[seat];
            const source = currentSource(state, seat);
            if (source === 'up')
              check(state.stock.length === 0, 'upcards only once the stock is dry');
            if (source === 'down') check(p.hand.length + p.up.length === 0, 'downcards come last');
          }
        }
        if (states[states.length - 1]?.phase === 'finished') finishedGames++;
      }),
      { numRuns: 100 },
    );
    // The move policy should drive most games to the end, exercising the endgame.
    expect(finishedGames).toBeGreaterThan(50);
  }, 60_000);
});
