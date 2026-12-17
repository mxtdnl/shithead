import { describe, expect, it } from 'vitest';
import { createGame } from './game';
import { createRng } from './rng';
import { fromDb, toDb } from './serialise';
import { player, playState, simulateRtdb } from './testUtils';
import type { GameState } from './types';

function sample(): GameState {
  return {
    ...playState({
      order: ['s0', 's1', 's3'],
      turn: 's3',
      stock: ['2C', '3D'],
      pile: ['9H', '3S'],
      burnedCount: 7,
      players: {
        s0: player(['4C', '5C', '6C'], ['8C', '9C', 'JC'], ['QC', null, 'AC']),
        s1: player(['4D'], [], [null, null, null]),
        s3: player([], ['KD'], ['QD', 'KH', 'AD']),
      },
    }),
    last: { type: 'play', seat: 's1', cards: ['3S'], source: 'hand', burned: null, drew: 0 },
  };
}

describe('toDb', () => {
  it('writes the BUILD_PLAN §3.4 shape', () => {
    expect(toDb(sample())).toEqual({
      version: 10,
      phase: 'play',
      order: 's0,s1,s3',
      turn: 's3',
      firstSeat: 's0',
      stock: '2C3D',
      pile: '9H3S',
      burnedCount: 7,
      winner: '',
      players: {
        s0: { hand: '4C5C6C', up: '8C9CJC', down: 'QC--AC', ready: true },
        s1: { hand: '4D', up: '', down: '------', ready: true },
        s3: { hand: '', up: 'KD', down: 'QDKHAD', ready: true },
      },
      last: '{"type":"play","seat":"s1","cards":["3S"],"source":"hand","burned":null,"drew":0}',
    });
  });

  it('writes "" for no last action and the winner seat once finished', () => {
    const db = toDb({ ...sample(), last: null, phase: 'finished', winner: 's1' });
    expect(db.last).toBe('');
    expect(db.winner).toBe('s1');
  });
});

describe('fromDb', () => {
  it('round-trips a fresh deal', () => {
    const game = createGame({ order: ['s2', 's4'], firstSeat: 's4', rng: createRng(9) });
    expect(fromDb(toDb(game))).toEqual(game);
  });

  it.each<GameState['last']>([
    null,
    { type: 'play', seat: 's0', cards: ['TC'], source: 'down', burned: 'ten', drew: 0 },
    { type: 'play', seat: 's0', cards: ['9C', '9D'], source: 'up', burned: 'quartet', drew: 0 },
    { type: 'failedDown', seat: 's3', card: '4C', pickedUp: 4 },
    { type: 'pickup', seat: 's1', pickedUp: 2 },
    { type: 'swap', seat: 's1' },
    { type: 'ready', seat: 's0' },
    { type: 'start', firstSeat: 's3' },
  ])('round-trips last = %j, directly and through the database', (last) => {
    const state = { ...sample(), last };
    expect(fromDb(toDb(state))).toEqual(state);
    expect(fromDb(simulateRtdb(toDb(state)))).toEqual(state);
  });

  it('restores empty strings and lists that the database dropped', () => {
    const db = simulateRtdb(toDb({ ...sample(), stock: [], pile: [], last: null })) as Record<
      string,
      unknown
    >;
    expect(db).not.toHaveProperty('stock');
    expect(db).not.toHaveProperty('pile');
    expect(db).not.toHaveProperty('winner');
    expect(db).not.toHaveProperty('last');
    const state = fromDb(db);
    expect(state.stock).toEqual([]);
    expect(state.pile).toEqual([]);
    expect(state.winner).toBeNull();
    expect(state.last).toBeNull();
  });

  it('treats a missing player node or field as empty', () => {
    const db = toDb(sample()) as unknown as { players: Record<string, unknown> };
    db.players.s1 = { ready: false };
    delete db.players.s3;
    const state = fromDb(db);
    expect(state.players.s1).toEqual({ hand: [], up: [], down: [null, null, null], ready: false });
    expect(state.players.s3).toEqual({ hand: [], up: [], down: [null, null, null], ready: false });
  });

  it('ignores the metadata the net layer adds', () => {
    expect(fromDb({ ...toDb(sample()), updatedBy: 'uid', updatedAt: 123 })).toEqual(sample());
  });

  it('reads an object that came back as an array by its indices', () => {
    const db = toDb(sample()) as unknown as Record<string, unknown>;
    // Seat keys are never numeric, so a players array can only be corrupt data.
    expect(() => fromDb({ ...db, players: [db.players] })).toThrow(/players\.0/);
  });

  const valid = toDb(sample()) as unknown as Record<string, unknown>;
  it.each<[string, unknown]>([
    ['not an object', 'game'],
    ['a missing order', { ...valid, order: undefined }],
    ['a one-seat order', { ...valid, order: 's0' }],
    ['a repeated seat', { ...valid, order: 's0,s0' }],
    ['an unknown seat', { ...valid, order: 's0,s9' }],
    ['an unknown phase', { ...valid, phase: 'lobby' }],
    ['a turn outside the order', { ...valid, turn: 's2' }],
    ['a bad winner', { ...valid, winner: 'x' }],
    ['a non-string card list', { ...valid, stock: 5 }],
    ['an invalid card', { ...valid, pile: '9H1Z' }],
    ['an odd-length card list', { ...valid, pile: '9H3' }],
    ['a negative version', { ...valid, version: -1 }],
    ['a missing version', { ...valid, version: undefined }],
    ['a fractional burned count', { ...valid, burnedCount: 1.5 }],
    [
      'a short down string',
      { ...valid, players: { ...(valid.players as object), s0: { down: 'QC' } } },
    ],
    [
      'a bad downcard',
      { ...valid, players: { ...(valid.players as object), s0: { down: 'QC--ZZ' } } },
    ],
    [
      'a non-boolean ready',
      { ...valid, players: { ...(valid.players as object), s0: { ready: 1 } } },
    ],
    ['an unknown player key', { ...valid, players: { ...(valid.players as object), x: {} } }],
    ['last that is not JSON', { ...valid, last: '{' }],
    ['last that is not an object', { ...valid, last: '7' }],
    ['last with an unknown type', { ...valid, last: '{"type":"dance","seat":"s0"}' }],
    [
      'a play with no cards',
      {
        ...valid,
        last: '{"type":"play","seat":"s0","cards":[],"source":"hand","burned":null,"drew":0}',
      },
    ],
    [
      'a failedDown with a bad card',
      { ...valid, last: '{"type":"failedDown","seat":"s0","card":"ZZ","pickedUp":1}' },
    ],
    ['a pickup with no count', { ...valid, last: '{"type":"pickup","seat":"s0"}' }],
    ['a swap with no seat', { ...valid, last: '{"type":"swap"}' }],
    ['a start with no seat', { ...valid, last: '{"type":"start"}' }],
  ])('rejects %s', (_label, value) => {
    expect(() => fromDb(value)).toThrow(/Invalid game data/);
  });
});

describe('simulateRtdb (test helper)', () => {
  it('drops empty strings, nulls and empty objects; turns numeric-keyed objects into arrays', () => {
    expect(
      simulateRtdb({ a: '', b: null, c: {}, d: { '0': 'x', '2': 'y' }, e: { f: '' }, g: 0 }),
    ).toEqual({
      d: ['x', undefined, 'y'],
      g: 0,
    });
    expect(simulateRtdb([1, '', 2])).toEqual([1, undefined, 2]);
  });
});
