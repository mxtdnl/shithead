// Web Audio synthesis and event mapping (Session 10, DESIGN_STYLE.md §12).
export {
  AudioEngine,
  GESTURE_EVENTS,
  installGestureUnlock,
  type AudioEngineOptions,
} from './engine';
export { playTransition, SOUND_GAP, soundsFor } from './mapper';
export { RECIPES, startAmbience, type Ambience } from './recipes';
export {
  SOUND_NAMES,
  type AudioLevels,
  type Channel,
  type SoundName,
  type SoundPlayer,
} from './sounds';
