import { describe, expect, it, vi } from 'vitest';
import { LocalDriver } from './LocalDriver';

const seats = [{ name: 'Sam' }, { name: 'Alex' }, { name: 'Priya' }];

describe('LocalDriver', () => {
  it('deals the same game for the same seed', () => {
    const a = new LocalDriver({ seats, seed: 42 }).value.state;
    const b = new LocalDriver({ seats, seed: 42 }).value.state;
    const c = new LocalDriver({ seats, seed: 43 }).value.state;
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.order).toEqual(['s0', 's1', 's2']);
    expect(a.phase).toBe('rearrange');
  });

  it('describes every seat and the viewer', () => {
    const d = new LocalDriver({
      seats: [...seats, { name: 'Bot', kind: 'bot' }],
      seed: 1,
      viewer: 2,
    });
    expect(d.value.viewerSeat).toBe('s2');
    expect(d.value.seats.s0).toEqual({
      name: 'Sam',
      kind: 'human',
      presence: 'online',
      controller: 'self',
    });
    expect(d.value.seats.s3).toMatchObject({ kind: 'bot', controller: 'bot' });
    // Bot seats are ready at the deal.
    expect(d.value.state.players.s3.ready).toBe(true);
  });

  it('honours a chosen first seat', () => {
    const d = new LocalDriver({ seats, seed: 1, firstSeat: 2 });
    expect(d.value.state.firstSeat).toBe('s2');
  });

  it('calls subscribers at once and after every accepted move', async () => {
    const d = new LocalDriver({ seats, seed: 7 });
    const listener = vi.fn();
    const off = d.subscribe(listener);
    expect(listener).toHaveBeenCalledTimes(1);
    const ok = await d.submit({ type: 'ready', seat: 's0' });
    expect(ok).toEqual({ ok: true, value: undefined });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.lastCall?.[0].state.players.s0.ready).toBe(true);
    off();
    await d.submit({ type: 'ready', seat: 's1' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('refuses illegal moves without changing state', async () => {
    const d = new LocalDriver({ seats, seed: 7 });
    const before = d.value;
    const result = await d.submit({ type: 'pickup', seat: 's0' });
    expect(result).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
    expect(d.value).toBe(before);
  });

  it('switches the viewer seat', () => {
    const d = new LocalDriver({ seats, seed: 7 });
    const listener = vi.fn();
    d.subscribe(listener);
    d.setViewerSeat('s2');
    expect(d.value.viewerSeat).toBe('s2');
    expect(listener).toHaveBeenCalledTimes(2);
    d.setViewerSeat('s2');
    d.setViewerSeat('s4');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('refuses moves and stops listeners once disposed', async () => {
    const d = new LocalDriver({ seats, seed: 7 });
    const listener = vi.fn();
    d.subscribe(listener);
    d.dispose();
    expect(await d.submit({ type: 'ready', seat: 's0' })).toMatchObject({
      ok: false,
      error: { code: 'DISPOSED' },
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('needs 2–5 seats', () => {
    expect(() => new LocalDriver({ seats: [{ name: 'Solo' }] })).toThrow(RangeError);
  });
});
