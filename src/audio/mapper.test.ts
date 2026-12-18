import { describe, expect, it } from 'vitest';
import type { GameState, LastAction, SeatId } from '../engine';
import { playState } from '../engine/testUtils';
import { playTransition, SOUND_GAP, soundsFor } from './mapper';
import type { SoundName, SoundPlayer } from './sounds';

/** A fake audio backend that records what it was asked to play. */
function fakePlayer() {
  const played: { name: SoundName; delay: number }[] = [];
  const player: SoundPlayer = { play: (name, delay = 0) => played.push({ name, delay }) };
  return { player, played, names: () => played.map((p) => p.name) };
}

const base = playState({ turn: 's1' });

function next(last: LastAction | null, patch: Partial<GameState> = {}): GameState {
  return { ...base, version: base.version + 1, turn: 's1', last, ...patch };
}

const play = (
  seat: SeatId,
  extra: Partial<Extract<LastAction, { type: 'play' }>> = {},
): LastAction => ({
  type: 'play',
  seat,
  cards: ['9H'],
  source: 'hand',
  burned: null,
  drew: 0,
  ...extra,
});

describe('soundsFor', () => {
  it('plays nothing for the first state, or when the version did not move on', () => {
    expect(soundsFor(null, next(play('s1')), 's0')).toEqual([]);
    expect(soundsFor(base, { ...base, last: play('s1') }, 's0')).toEqual([]);
  });

  it('snaps a card onto the pile, and slides the cards drawn after it', () => {
    expect(soundsFor(base, next(play('s1')), 's0')).toEqual(['snap']);
    expect(soundsFor(base, next(play('s1', { drew: 2 })), 's0')).toEqual(['snap', 'slide']);
  });

  it('flips a downcard played successfully', () => {
    expect(soundsFor(base, next(play('s1', { source: 'down' })), 's0')).toEqual(['flip']);
  });

  it('burns on a ten or a quartet', () => {
    expect(soundsFor(base, next(play('s1', { burned: 'ten', cards: ['TH'] })), 's0')).toEqual([
      'snap',
      'burn',
    ]);
    expect(
      soundsFor(base, next(play('s1', { burned: 'quartet', source: 'up', drew: 1 })), 's0'),
    ).toEqual(['snap', 'burn', 'slide']);
  });

  it('riffles a pickup', () => {
    expect(soundsFor(base, next({ type: 'pickup', seat: 's1', pickedUp: 6 }), 's0')).toEqual([
      'riffle',
    ]);
  });

  it('flips then riffles a failed downcard', () => {
    expect(
      soundsFor(base, next({ type: 'failedDown', seat: 's1', card: '4D', pickedUp: 3 }), 's0'),
    ).toEqual(['flip', 'riffle']);
  });

  it('chimes when it becomes your turn, not while it stays yours', () => {
    expect(soundsFor(base, next(play('s1'), { turn: 's0' }), 's0')).toEqual(['snap', 'chime']);
    const mine = { ...base, turn: 's0' as SeatId };
    expect(soundsFor(mine, next(play('s0', { cards: ['2H'] }), { turn: 's0' }), 's0')).toEqual([
      'snap',
    ]);
    // Someone else's turn coming round is silent.
    expect(soundsFor(mine, next(play('s0'), { turn: 's1' }), 's0')).toEqual(['snap']);
  });

  it('chimes when the game opens on your turn', () => {
    const rearrange: GameState = { ...base, phase: 'rearrange', turn: 's0' };
    expect(soundsFor(rearrange, next({ type: 'ready', seat: 's1' }, { turn: 's0' }), 's0')).toEqual(
      ['chime'],
    );
  });

  it('slides your own swaps and ignores others’', () => {
    const rearrange: GameState = { ...base, phase: 'rearrange' };
    const swap = (seat: SeatId) => ({
      ...next({ type: 'swap', seat }),
      phase: 'rearrange' as const,
    });
    expect(soundsFor(rearrange, swap('s0'), 's0')).toEqual(['slide']);
    expect(soundsFor(rearrange, swap('s1'), 's0')).toEqual([]);
  });

  it('plays the win when the game ends, instead of a chime', () => {
    const finished = next(play('s1'), { phase: 'finished', winner: 's1', turn: 's0' });
    expect(soundsFor(base, finished, 's0')).toEqual(['snap', 'win']);
    expect(
      soundsFor(finished, { ...finished, version: finished.version + 1, last: null }, 's0'),
    ).toEqual([]);
  });
});

describe('playTransition', () => {
  it('plays each sound on the backend, one after another', () => {
    const fake = fakePlayer();
    const played = playTransition(
      fake.player,
      base,
      next(play('s1', { burned: 'ten' }), { turn: 's0' }),
      's0',
    );
    expect(played).toEqual(['snap', 'burn', 'chime']);
    expect(fake.played).toEqual([
      { name: 'snap', delay: 0 },
      { name: 'burn', delay: SOUND_GAP },
      { name: 'chime', delay: 2 * SOUND_GAP },
    ]);
  });

  it('plays nothing when nothing changed', () => {
    const fake = fakePlayer();
    playTransition(fake.player, base, base, 's0');
    expect(fake.names()).toEqual([]);
  });
});
