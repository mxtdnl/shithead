import { describe, expect, it } from 'vitest';
import type { GameState, LastAction } from '../../engine';
import { player, playState } from '../../engine/testUtils';
import { cueFor } from './cues';

const base = playState({
  order: ['s0', 's1', 's2'],
  players: { s1: player(['4C'], [], ['2D', '3D', '4D']) },
});

function after(last: LastAction, patch: Partial<GameState> = {}): GameState {
  return { ...base, version: base.version + 1, last, ...patch };
}

describe('cueFor', () => {
  it('is null for the first state, for no change and for a new game', () => {
    expect(cueFor(null, base)).toBeNull();
    expect(cueFor(base, base)).toBeNull();
    expect(
      cueFor(base, { ...base, version: 1, last: { type: 'start', firstSeat: 's0' } }),
    ).toBeNull();
  });

  it('plays, by seat index in turn order', () => {
    const cue = cueFor(
      base,
      after({ type: 'play', seat: 's1', cards: ['4C'], source: 'hand', burned: null, drew: 1 }),
    );
    expect(cue).toMatchObject({ kind: 'play', seat: 1 });
  });

  it('burns, telling a 10 from a quartet', () => {
    expect(
      cueFor(
        base,
        after({ type: 'play', seat: 's2', cards: ['TC'], source: 'hand', burned: 'ten', drew: 0 }),
      ),
    ).toMatchObject({ kind: 'burn', seat: 2, quartet: false });
    expect(
      cueFor(
        base,
        after({
          type: 'play',
          seat: 's0',
          cards: ['9C'],
          source: 'up',
          burned: 'quartet',
          drew: 0,
        }),
      ),
    ).toMatchObject({ kind: 'burn', seat: 0, quartet: true });
  });

  it('flips a downcard from the slot that emptied', () => {
    const players = { ...base.players, s1: player(['4C'], [], ['2D', null, '4D']) };
    expect(
      cueFor(
        base,
        after(
          { type: 'play', seat: 's1', cards: ['3D'], source: 'down', burned: null, drew: 0 },
          { players },
        ),
      ),
    ).toMatchObject({ kind: 'flip', seat: 1, slot: 1, card: '3D', failed: false });
    expect(
      cueFor(base, after({ type: 'failedDown', seat: 's1', card: '3D', pickedUp: 4 }, { players })),
    ).toMatchObject({ kind: 'flip', seat: 1, slot: 1, card: '3D', failed: true });
  });

  it('picks up, and slides swapped cards', () => {
    expect(cueFor(base, after({ type: 'pickup', seat: 's2', pickedUp: 3 }))).toMatchObject({
      kind: 'pickup',
      seat: 2,
    });
    expect(cueFor(base, after({ type: 'swap', seat: 's0' }))).toMatchObject({
      kind: 'draw',
      seat: 0,
      count: 0,
    });
    expect(cueFor(base, after({ type: 'ready', seat: 's0' }))).toBeNull();
  });

  it('gives every cue a new id', () => {
    const last: LastAction = { type: 'pickup', seat: 's0', pickedUp: 1 };
    const a = cueFor(base, after(last));
    const b = cueFor(base, after(last));
    expect(a?.id).not.toBe(b?.id);
  });
});
