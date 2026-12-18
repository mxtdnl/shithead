// Sound settings (DESIGN_STYLE.md §12), remembered in localStorage.

import { create } from 'zustand';

export const SETTINGS_KEY = 'shithead.sound';

export interface Channel {
  on: boolean;
  /** 0–1. */
  volume: number;
}

export interface SoundSettings {
  /** The master switch is the mute: off silences everything at once. */
  master: Channel;
  effects: Channel;
  ambience: Channel;
}

export type ChannelName = keyof SoundSettings;

/** Master 80%, effects on at 70%, ambience off (at 50% when turned on). */
export const DEFAULT_SETTINGS: SoundSettings = {
  master: { on: true, volume: 0.8 },
  effects: { on: true, volume: 0.7 },
  ambience: { on: false, volume: 0.5 },
};

const CHANNELS: readonly ChannelName[] = ['master', 'effects', 'ambience'];

function clampVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback;
}

/** Stored settings over the defaults; anything missing or malformed falls back. */
export function parseSettings(raw: string | null): SoundSettings {
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  const source = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const result = { ...DEFAULT_SETTINGS };
  for (const name of CHANNELS) {
    const fallback = DEFAULT_SETTINGS[name];
    const c = source[name];
    const channel = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
    result[name] = {
      on: typeof channel.on === 'boolean' ? channel.on : fallback.on,
      volume: clampVolume(channel.volume, fallback.volume),
    };
  }
  return result;
}

export function loadSettings(): SoundSettings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: SoundSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private browsing: the settings last until the tab closes.
  }
}

interface SettingsStore extends SoundSettings {
  setOn: (channel: ChannelName, on: boolean) => void;
  setVolume: (channel: ChannelName, volume: number) => void;
  /** Re-reads localStorage (tests, and another tab's change). */
  reload: () => void;
}

/** The sound settings; every change is saved at once. */
export const useSettings = create<SettingsStore>((set, get) => {
  const update = (channel: ChannelName, patch: Partial<Channel>) => {
    const current = get();
    const next: SoundSettings = {
      master: current.master,
      effects: current.effects,
      ambience: current.ambience,
      [channel]: { ...current[channel], ...patch },
    };
    saveSettings(next);
    set(next);
  };
  return {
    ...loadSettings(),
    setOn: (channel, on) => update(channel, { on }),
    setVolume: (channel, volume) =>
      update(channel, { volume: clampVolume(volume, get()[channel].volume) }),
    reload: () => set(loadSettings()),
  };
});

/** The plain settings, without the store's functions. */
export function soundSettings(store: SoundSettings): SoundSettings {
  return { master: store.master, effects: store.effects, ambience: store.ambience };
}
