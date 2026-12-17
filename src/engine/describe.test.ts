import { describe, expect, it } from 'vitest';
import type { SeatId } from './cards';
import { describeAction } from './describe';
import type { LastAction } from './types';

const names: Partial<Record<SeatId, string>> = { s0: 'Sam', s1: 'Alex', s2: 'Jo' };

describe('describeAction', () => {
  it.each<[LastAction, string]>([
    [
      { type: 'play', seat: 's0', cards: ['9C', '9D'], source: 'hand', burned: null, drew: 2 },
      'Sam played two nines',
    ],
    [
      { type: 'play', seat: 's0', cards: ['8C'], source: 'up', burned: null, drew: 0 },
      'Sam played an eight',
    ],
    [
      { type: 'play', seat: 's1', cards: ['AC'], source: 'hand', burned: null, drew: 0 },
      'Alex played an ace',
    ],
    [
      {
        type: 'play',
        seat: 's1',
        cards: ['6C', '6D', '6H'],
        source: 'hand',
        burned: null,
        drew: 0,
      },
      'Alex played three sixes',
    ],
    [
      { type: 'play', seat: 's0', cards: ['TC'], source: 'hand', burned: 'ten', drew: 1 },
      'Sam played a ten — into the fire!',
    ],
    [
      { type: 'play', seat: 's0', cards: ['QC'], source: 'hand', burned: 'quartet', drew: 0 },
      'Sam played a queen. Four of a kind — into the fire!',
    ],
    [
      {
        type: 'play',
        seat: 's0',
        cards: ['JC', 'JD', 'JH', 'JS'],
        source: 'hand',
        burned: 'quartet',
        drew: 0,
      },
      'Sam played four jacks. Four of a kind — into the fire!',
    ],
    [
      { type: 'play', seat: 's2', cards: ['KH'], source: 'down', burned: null, drew: 0 },
      'Jo turned the king of hearts',
    ],
    [
      { type: 'failedDown', seat: 's2', card: '4C', pickedUp: 5 },
      'Jo turned the four of clubs. Pick up!',
    ],
    [{ type: 'pickup', seat: 's1', pickedUp: 7 }, 'Alex picked up 7 cards'],
    [{ type: 'pickup', seat: 's1', pickedUp: 1 }, 'Alex picked up 1 card'],
    [{ type: 'swap', seat: 's0' }, 'Sam swapped a card'],
    [{ type: 'ready', seat: 's2' }, 'Jo is ready'],
    [{ type: 'start', firstSeat: 's1' }, 'Alex goes first'],
    [{ type: 'pickup', seat: 's4', pickedUp: 2 }, 'Someone picked up 2 cards'],
  ])('%j → %s', (last, text) => {
    expect(describeAction(last, names)).toBe(text);
  });

  it('announces the winner after the winning play', () => {
    expect(
      describeAction(
        { type: 'play', seat: 's0', cards: ['9C'], source: 'up', burned: null, drew: 0 },
        names,
        's0',
      ),
    ).toBe('Sam played a nine. Sam wins!');
    expect(
      describeAction(
        { type: 'play', seat: 's0', cards: ['TC'], source: 'down', burned: 'ten', drew: 0 },
        names,
        's0',
      ),
    ).toBe('Sam turned the ten of clubs — into the fire! Sam wins!');
  });

  it('does not announce a winner for other actions', () => {
    expect(describeAction({ type: 'pickup', seat: 's1', pickedUp: 3 }, names, 's0')).toBe(
      'Alex picked up 3 cards',
    );
  });
});
