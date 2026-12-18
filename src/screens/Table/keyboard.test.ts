import { describe, expect, it } from 'vitest';
import { keyAction, nextIndex } from './keyboard';

describe('keyAction', () => {
  it('maps the table keys (DESIGN_STYLE.md §14)', () => {
    expect(keyAction({ key: 'ArrowLeft' })).toEqual({ type: 'move', delta: -1 });
    expect(keyAction({ key: 'ArrowRight' })).toEqual({ type: 'move', delta: 1 });
    expect(keyAction({ key: 'Home' })).toEqual({ type: 'first' });
    expect(keyAction({ key: 'End' })).toEqual({ type: 'last' });
    expect(keyAction({ key: ' ' })).toEqual({ type: 'toggle' });
    expect(keyAction({ key: 'Enter' })).toEqual({ type: 'play' });
    expect(keyAction({ key: 'p' })).toEqual({ type: 'pickup' });
    expect(keyAction({ key: 'P' })).toEqual({ type: 'pickup' });
    expect(keyAction({ key: 'r' })).toEqual({ type: 'readPile' });
  });

  it('leaves other keys and shortcuts alone', () => {
    expect(keyAction({ key: 'Tab' })).toBeNull();
    expect(keyAction({ key: 'x' })).toBeNull();
    expect(keyAction({ key: 'r', ctrlKey: true })).toBeNull();
    expect(keyAction({ key: 'p', metaKey: true })).toBeNull();
    expect(keyAction({ key: 'ArrowLeft', altKey: true })).toBeNull();
  });
});

describe('nextIndex', () => {
  it('moves within the row and stops at the ends', () => {
    expect(nextIndex({ type: 'move', delta: 1 }, 0, 3)).toBe(1);
    expect(nextIndex({ type: 'move', delta: 1 }, 2, 3)).toBe(2);
    expect(nextIndex({ type: 'move', delta: -1 }, 0, 3)).toBe(0);
    expect(nextIndex({ type: 'first' }, 2, 3)).toBe(0);
    expect(nextIndex({ type: 'last' }, 0, 3)).toBe(2);
  });

  it('copes with an empty row', () => {
    expect(nextIndex({ type: 'move', delta: 1 }, 0, 0)).toBe(0);
  });
});
