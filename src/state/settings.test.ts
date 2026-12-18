import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  parseSettings,
  SETTINGS_KEY,
  soundSettings,
  useSettings,
} from './settings';

beforeEach(() => {
  localStorage.clear();
  useSettings.getState().reload();
});

describe('sound settings', () => {
  it('defaults to master 80%, effects on at 70%, ambience off', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      master: { on: true, volume: 0.8 },
      effects: { on: true, volume: 0.7 },
      ambience: { on: false, volume: 0.5 },
    });
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(soundSettings(useSettings.getState())).toEqual(DEFAULT_SETTINGS);
  });

  it('saves every change to localStorage at once', () => {
    const { setOn, setVolume } = useSettings.getState();
    setOn('ambience', true);
    setVolume('effects', 0.25);
    setOn('master', false);
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
    expect(stored).toEqual({
      master: { on: false, volume: 0.8 },
      effects: { on: true, volume: 0.25 },
      ambience: { on: true, volume: 0.5 },
    });
  });

  it('comes back after a reload', () => {
    useSettings.getState().setVolume('master', 0.4);
    useSettings.setState({ master: { on: true, volume: 1 } }); // stray in-memory change
    useSettings.getState().reload();
    expect(useSettings.getState().master).toEqual({ on: true, volume: 0.4 });
  });

  it('clamps volumes to 0–1', () => {
    useSettings.getState().setVolume('effects', 3);
    expect(useSettings.getState().effects.volume).toBe(1);
    useSettings.getState().setVolume('effects', -1);
    expect(useSettings.getState().effects.volume).toBe(0);
  });

  it('falls back to the defaults for anything missing or malformed', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[]')).toEqual(DEFAULT_SETTINGS);
    expect(
      parseSettings(JSON.stringify({ master: { on: 'yes', volume: 0.3 }, effects: null })),
    ).toEqual({ ...DEFAULT_SETTINGS, master: { on: true, volume: 0.3 } });
    expect(parseSettings(JSON.stringify({ ambience: { on: true, volume: 7 } })).ambience).toEqual({
      on: true,
      volume: 1,
    });
  });
});
