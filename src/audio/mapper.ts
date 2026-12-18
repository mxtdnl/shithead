// Sounds from state.last diffs (DESIGN_STYLE.md §12): the same rules for local and live games.

import type { GameState, SeatId } from '../engine';
import type { SoundName, SoundPlayer } from './sounds';

/**
 * The sounds for the change from `prev` to `next`, as heard from `viewer`'s chair, in the
 * order they play. Nothing for the first state seen, or when the game did not move on.
 */
export function soundsFor(prev: GameState | null, next: GameState, viewer: SeatId): SoundName[] {
  if (!prev || next.version <= prev.version) return [];
  const sounds: SoundName[] = [];
  const last = next.last;
  switch (last?.type) {
    case 'play':
      sounds.push(last.source === 'down' ? 'flip' : 'snap');
      if (last.burned) sounds.push('burn');
      if (last.drew > 0) sounds.push('slide');
      break;
    case 'failedDown':
      sounds.push('flip', 'riffle');
      break;
    case 'pickup':
      sounds.push('riffle');
      break;
    case 'swap':
      // Your own cards changing places; others' rearranging is silent.
      if (last.seat === viewer) sounds.push('slide');
      break;
    default:
      break;
  }
  if (next.phase === 'finished' && prev.phase !== 'finished') {
    sounds.push('win');
  } else if (
    next.phase === 'play' &&
    next.turn === viewer &&
    (prev.phase !== 'play' || prev.turn !== viewer)
  ) {
    sounds.push('chime');
  }
  return sounds;
}

/** Seconds between the sounds of one transition, so a burn is not lost under its snap. */
export const SOUND_GAP = 0.12;

/** Plays the sounds for a transition on `player`, one after another; returns what it played. */
export function playTransition(
  player: SoundPlayer,
  prev: GameState | null,
  next: GameState,
  viewer: SeatId,
): SoundName[] {
  const sounds = soundsFor(prev, next, viewer);
  sounds.forEach((name, i) => player.play(name, i * SOUND_GAP));
  return sounds;
}
