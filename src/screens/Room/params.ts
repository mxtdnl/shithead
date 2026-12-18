// Test hooks for live tables, honoured in development and emulator (e2e) builds only.

import { TAKEOVER_MS } from '../../net/roles';

const TEST_HOOKS = import.meta.env.DEV || import.meta.env.MODE === 'emulator';

export interface RoomParams {
  takeoverMs: number;
  /** Seeded deals: game n is dealt with createRng(seed + n). */
  seed: number | null;
  /** Bot think time in ms (default 700–1200). */
  thinkMs: number | null;
}

/**
 * Reads ?takeoverMs=, ?seed= and ?think= — honoured in development and emulator builds
 * only, never in production.
 */
export function readRoomParams(search: string, enabled = TEST_HOOKS): RoomParams {
  if (!enabled) return { takeoverMs: TAKEOVER_MS, seed: null, thinkMs: null };
  const params = new URLSearchParams(search);
  const int = (key: string) => {
    const raw = params.get(key);
    const n = raw === null || raw.trim() === '' ? NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  };
  const takeover = int('takeoverMs');
  return {
    takeoverMs: takeover !== null && takeover > 0 ? takeover : TAKEOVER_MS,
    seed: int('seed'),
    thinkMs: int('think'),
  };
}
