import { describe, expect, it } from 'vitest';
import type { SeatId } from './cards';
import { applyMove, createGame } from './game';
import { legalMoves } from './legal';
import { createRng } from './rng';
import { deepFreeze, player, playState } from './testUtils';
import type { Move } from './types';

describe('legalMoves', () => {
  it('rearrange phase: every hand/upcard swap, then ready', () => {
    const game = deepFreeze(
      createGame({ order: ['s0', 's1'], firstSeat: 's0', rng: createRng(3) }),
    );
    const moves = legalMoves(game, 's1');
    const p = game.players.s1;
    expect(moves).toHaveLength(10);
    expect(moves[0]).toEqual({ type: 'swap', seat: 's1', handCard: p.hand[0], upCard: p.up[0] });
    expect(moves[9]).toEqual({ type: 'ready', seat: 's1' });
    const ready = applyMove(game, { type: 'ready', seat: 's1' });
    expect(ready.ok && legalMoves(ready.value, 's1')).toEqual([]);
  });

  it('play phase: every subset of each legal rank, low to high, then pickup', () => {
    const state = playState({
      pile: ['8H'],
      players: { s0: player(['9C', '4D', '9D', 'TS', '9S'], [], ['QC', null, null]) },
    });
    expect(legalMoves(state, 's0')).toEqual<Move[]>([
      { type: 'play', seat: 's0', cards: ['9C'] },
      { type: 'play', seat: 's0', cards: ['9D'] },
      { type: 'play', seat: 's0', cards: ['9S'] },
      { type: 'play', seat: 's0', cards: ['9C', '9D'] },
      { type: 'play', seat: 's0', cards: ['9C', '9S'] },
      { type: 'play', seat: 's0', cards: ['9D', '9S'] },
      { type: 'play', seat: 's0', cards: ['9C', '9D', '9S'] },
      { type: 'play', seat: 's0', cards: ['TS'] },
      { type: 'pickup', seat: 's0' },
    ]);
  });

  it('plays from upcards when that is the source', () => {
    const state = playState({ players: { s0: player([], ['KD', '5C']) } });
    expect(legalMoves(state, 's0')).toEqual<Move[]>([
      { type: 'play', seat: 's0', cards: ['5C'] },
      { type: 'play', seat: 's0', cards: ['KD'] },
    ]);
  });

  it('offers each remaining downcard slot', () => {
    const state = playState({ pile: ['AS'], players: { s0: player([], [], ['4C', null, '5D']) } });
    expect(legalMoves(state, 's0')).toEqual<Move[]>([
      { type: 'playDown', seat: 's0', slot: 0 },
      { type: 'playDown', seat: 's0', slot: 2 },
      { type: 'pickup', seat: 's0' },
    ]);
  });

  it('only pickup when nothing beats the pile', () => {
    const state = playState({ pile: ['AS'], players: { s0: player(['4C', 'KD']) } });
    expect(legalMoves(state, 's0')).toEqual<Move[]>([{ type: 'pickup', seat: 's0' }]);
  });

  it.each<[string, ReturnType<typeof playState>, SeatId]>([
    ['out of turn', playState({}), 's1'],
    ['for a seat not in the game', playState({}), 's4'],
    ['once the game is finished', { ...playState({}), phase: 'finished', winner: 's1' }, 's0'],
    [
      'with no cards left',
      playState({ players: { s0: player([], [], [null, null, null]) } }),
      's0',
    ],
  ])('returns nothing %s', (_label, state, seat) => {
    expect(legalMoves(state, seat)).toEqual([]);
  });
});
