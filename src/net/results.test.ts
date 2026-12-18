import { describe, expect, it } from 'vitest';
import { createGame, createRng, type GameState } from '../engine';
import { buildResult, scoreboard, survivingShitheads, type DbResult } from './results';
import type { DbSeat, DbSeats } from './types';

const seats: DbSeats = {
  s0: { kind: 'human', uid: 'alice', name: 'Alice', joinedAt: 1, controller: 'self' },
  s1: { kind: 'human', uid: 'bob', name: 'Bob', joinedAt: 2, controller: 'self' },
  s2: { kind: 'bot', name: 'Landlord', joinedAt: 3 },
};

function finished(): GameState {
  const base = createGame({ order: ['s0', 's1', 's2'], firstSeat: 's0', rng: createRng(1) });
  return {
    ...base,
    phase: 'finished',
    winner: 's0',
    players: {
      ...base.players,
      s0: { hand: [], up: [], down: [null, null, null], ready: true },
      s1: { ...base.players.s1, hand: ['2C', '3C', '4C', '5C'] },
    },
  };
}

function result(winner: 's0' | 's1' | 's2', losers: DbResult['shitheads']): DbResult {
  return {
    endedAt: 1,
    winner: { seat: winner, name: 'x' },
    shitheads: losers,
    counts: {},
    players: {
      s0: { name: 'Alice', kind: 'human', uid: 'alice' },
      s1: { name: 'Bob', kind: 'human', uid: 'bob' },
      s2: { name: 'Landlord', kind: 'bot' },
    },
  };
}

describe('buildResult', () => {
  it('records the winner, the Shitheads, counts and players', () => {
    const r = buildResult(finished(), seats, 99);
    expect(r.endedAt).toBe(99);
    expect(r.winner).toEqual({ seat: 's0', name: 'Alice', uid: 'alice' });
    expect(r.shitheads).toEqual({ s1: 'Bob' });
    expect(r.counts).toEqual({ s0: 0, s1: 10, s2: 9 });
    expect(r.players.s2).toEqual({ name: 'Landlord', kind: 'bot' });
  });

  it('refuses a game in progress', () => {
    expect(() =>
      buildResult(
        createGame({ order: ['s0', 's1'], firstSeat: 's0', rng: createRng(1) }),
        seats,
        1,
      ),
    ).toThrow();
  });
});

describe('survivingShitheads', () => {
  const order = ['s0', 's1', 's2'] as const;
  it('is null before the first game', () => {
    expect(survivingShitheads(null, seats, [...order])).toBeNull();
  });
  it('keeps Shitheads still in their seat', () => {
    expect(
      survivingShitheads(result('s0', { s1: 'Bob', s2: 'Landlord' }), seats, [...order]),
    ).toEqual(['s1', 's2']);
  });
  it('ignores a Shithead who has left, or whose chair someone else now holds', () => {
    const r = result('s0', { s1: 'Bob' });
    const left: DbSeats = { ...seats, s1: { ...(seats.s1 as DbSeat), left: true } };
    expect(survivingShitheads(r, left, ['s0', 's2'])).toEqual([]);
    const swapped: DbSeats = {
      ...seats,
      s1: { ...(seats.s1 as DbSeat), uid: 'carol', name: 'Carol' },
    };
    expect(survivingShitheads(r, swapped, [...order])).toEqual([]);
  });
});

describe('scoreboard', () => {
  it('counts wins, Shitheads and games per player, best first', () => {
    const rows = scoreboard({
      g1: result('s0', { s1: 'Bob' }),
      g2: result('s2', { s1: 'Bob', s0: 'Alice' }),
      g3: result('s0', { s2: 'Landlord' }),
    });
    expect(rows).toEqual([
      { id: 'alice', name: 'Alice', wins: 2, shitheads: 1, games: 3 },
      { id: 'bot:Landlord', name: 'Landlord', wins: 1, shitheads: 1, games: 3 },
      { id: 'bob', name: 'Bob', wins: 0, shitheads: 2, games: 3 },
    ]);
  });
  it('follows a human across seats and name changes by uid', () => {
    const later = result('s1', {});
    later.players = { s1: { name: 'Ali', kind: 'human', uid: 'alice' } };
    const rows = scoreboard({ g1: result('s0', {}), g2: later });
    expect(rows.find((r) => r.id === 'alice')).toEqual({
      id: 'alice',
      name: 'Ali',
      wins: 2,
      shitheads: 0,
      games: 2,
    });
  });
  it('is empty without results', () => {
    expect(scoreboard(null)).toEqual([]);
  });
});
