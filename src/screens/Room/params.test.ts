import { describe, expect, it } from 'vitest';
import { TAKEOVER_MS } from '../../net/roles';
import { readRoomParams } from './params';

describe('readRoomParams', () => {
  it('reads ?takeoverMs=, ?seed= and ?think= in test builds', () => {
    expect(readRoomParams('?takeoverMs=2000&seed=7&think=0', true)).toEqual({
      takeoverMs: 2000,
      seed: 7,
      thinkMs: 0,
    });
  });
  it('falls back to the defaults for missing or nonsense values', () => {
    expect(readRoomParams('?takeoverMs=0&seed=x', true)).toEqual({
      takeoverMs: TAKEOVER_MS,
      seed: null,
      thinkMs: null,
    });
  });
  it('ignores them in production', () => {
    expect(readRoomParams('?takeoverMs=2000&seed=7', false)).toEqual({
      takeoverMs: TAKEOVER_MS,
      seed: null,
      thinkMs: null,
    });
  });
});
