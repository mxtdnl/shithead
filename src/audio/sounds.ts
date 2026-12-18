// The game's sounds (DESIGN_STYLE.md §12).

export const SOUND_NAMES = ['snap', 'slide', 'riffle', 'flip', 'burn', 'chime', 'win'] as const;

/**
 * snap: a card lands on the pile · slide: draw or deal · riffle: pickup · flip: a downcard
 * turned · burn: 10 or quartet · chime: it becomes your turn · win: game over.
 */
export type SoundName = (typeof SOUND_NAMES)[number];

/** Anything that can play a sound by name: the AudioEngine, or a fake in tests. */
export interface SoundPlayer {
  /** Plays `name`, `delay` seconds from now (default 0). */
  play(name: SoundName, delay?: number): void;
}

export interface Channel {
  on: boolean;
  /** 0–1. */
  volume: number;
}

/** The three gain stages the engine drives (the same shape as the settings store). */
export interface AudioLevels {
  master: Channel;
  effects: Channel;
  ambience: Channel;
}
