// Wires the sound settings to the one AudioEngine (DESIGN_STYLE.md §12). Screens may import
// both src/audio and src/state; neither imports the other.
import { AudioEngine, installGestureUnlock } from '../audio';
import { SETTINGS_KEY, soundSettings, useSettings } from '../state';

/** The app's audio: silent until the first user gesture creates its AudioContext. */
export const audio = new AudioEngine({ levels: soundSettings(useSettings.getState()) });

let started = false;

/** Once, at boot: unlock on gestures and follow the settings (this tab's and other tabs'). */
export function startSound(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  installGestureUnlock(audio);
  useSettings.subscribe((s) => audio.setLevels(soundSettings(s)));
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) useSettings.getState().reload();
  });
}
