import { describe, expect, it } from 'vitest';
import type { SeatMeta } from '../../drivers';
import { aCard, roundLine, seatToasts, toastFor } from './copy';

const names = { s0: 'Sam', s1: 'Alex' } as const;

describe('table copy (DESIGN_STYLE.md §13)', () => {
  it('names the round', () => {
    expect(roundLine('s0', 's0', names)).toBe('Your round');
    expect(roundLine('s1', 's0', names)).toBe("Alex's round");
  });

  it('says a card with the right article', () => {
    expect(aCard('9H')).toBe('a 9');
    expect(aCard('8C')).toBe('an 8');
    expect(aCard('AS')).toBe('an Ace');
    expect(aCard('TD')).toBe('a 10');
    expect(aCard('JD')).toBe('a Jack');
  });

  it('toasts burns and failed downcards only', () => {
    expect(
      toastFor(
        { type: 'play', seat: 's0', cards: ['TC'], source: 'hand', burned: 'ten', drew: 0 },
        names,
      ),
    ).toEqual({ message: 'Into the fire!', tone: 'info' });
    expect(
      toastFor(
        { type: 'play', seat: 's0', cards: ['9C'], source: 'hand', burned: 'quartet', drew: 0 },
        names,
      ),
    ).toEqual({ message: 'Four of a kind — into the fire!', tone: 'info' });
    expect(toastFor({ type: 'failedDown', seat: 's1', card: '4C', pickedUp: 5 }, names)).toEqual({
      message: 'Alex turned a 4. Pick up!',
      tone: 'error',
    });
    expect(
      toastFor(
        { type: 'play', seat: 's0', cards: ['9C'], source: 'hand', burned: null, drew: 0 },
        names,
      ),
    ).toBeNull();
    expect(toastFor(null, names)).toBeNull();
  });
});

describe('seatToasts', () => {
  const meta = (over: Partial<SeatMeta> = {}): SeatMeta => ({
    name: 'Alex',
    kind: 'human',
    presence: 'online',
    controller: 'self',
    ...over,
  });
  const order = ['s0', 's1'] as const;

  it('says when someone steps outside, when the landlord steps in, and when they are back', () => {
    const online = { s1: meta() };
    const away = { s1: meta({ presence: 'offline' }) };
    const taken = { s1: meta({ presence: 'offline', controller: 'bot' }) };
    const back = { s1: meta() };
    expect(seatToasts(online, away, order)).toEqual(['Alex stepped outside']);
    expect(seatToasts(away, taken, order)).toEqual(["The landlord's playing for Alex"]);
    expect(seatToasts(taken, back, order)).toEqual(["Alex's back at the table"]);
  });

  it('is quiet when nothing changes, and for bots', () => {
    expect(seatToasts({ s1: meta() }, { s1: meta() }, order)).toEqual([]);
    const bot = meta({ name: 'Landlord', kind: 'bot', controller: 'bot' });
    expect(seatToasts({ s0: bot }, { s0: { ...bot, presence: 'offline' } }, order)).toEqual([]);
  });
});
