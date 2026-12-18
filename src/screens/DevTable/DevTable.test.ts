import { describe, expect, it } from 'vitest';
import { LocalDriver } from '../../drivers';
import { followSeat, readDevParams } from './DevTable';

describe('readDevParams', () => {
  const seed = () => 99;

  it('reads seed, players, viewer and follow', () => {
    expect(readDevParams('?seed=7&players=5&viewer=4&follow=0', seed)).toEqual({
      seed: 7,
      players: 5,
      viewer: 4,
      follow: false,
    });
  });

  it('defaults and clamps', () => {
    expect(readDevParams('', seed)).toEqual({ seed: 99, players: 3, viewer: 0, follow: true });
    expect(readDevParams('?players=9&viewer=7', seed)).toMatchObject({ players: 5, viewer: 4 });
    expect(readDevParams('?players=1&seed=x', seed)).toMatchObject({ players: 2, seed: 99 });
  });
});

describe('followSeat', () => {
  it('moves to the next seat still choosing, then to whoever has the turn', async () => {
    const d = new LocalDriver({ seats: [{ name: 'A' }, { name: 'B' }], seed: 5, firstSeat: 1 });
    expect(followSeat(d.value)).toBeNull();
    await d.submit({ type: 'ready', seat: 's0' });
    expect(followSeat(d.value)).toBe('s1');
    d.setViewerSeat('s1');
    await d.submit({ type: 'ready', seat: 's1' });
    expect(d.value.state.turn).toBe('s1');
    expect(followSeat(d.value)).toBeNull();
    d.setViewerSeat('s0');
    expect(followSeat(d.value)).toBe('s1');
  });
});
