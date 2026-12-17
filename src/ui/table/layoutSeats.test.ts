import { describe, expect, it } from 'vitest';
import { breakpointFor, layoutSeats, type Breakpoint, type SeatSlot } from './layoutSeats';

const BREAKPOINTS: Breakpoint[] = ['phone', 'tablet', 'desktop'];

/** DESIGN_STYLE.md §2.1: opponents clockwise from the viewer. */
const EXPECTED: Record<number, SeatSlot[]> = {
  2: ['top'],
  3: ['top-left', 'top-right'],
  4: ['left', 'top', 'right'],
  5: ['left', 'top-left', 'top-right', 'right'],
};

describe('layoutSeats', () => {
  for (const bp of BREAKPOINTS) {
    for (const n of [2, 3, 4, 5]) {
      for (let viewer = 0; viewer < n; viewer++) {
        it(`${n} players, viewer ${viewer}, ${bp}`, () => {
          const seats = layoutSeats(n, viewer, bp);
          expect(seats).toHaveLength(n);
          seats.forEach((p, i) => expect(p.seat).toBe(i));

          // The viewer is always at the bottom.
          const me = seats[viewer];
          expect(me).toMatchObject({ slot: 'bottom', offset: 0, rowIndex: null });
          expect(seats.filter((p) => p.slot === 'bottom')).toHaveLength(1);

          // Opponents, in clockwise order after the viewer.
          const opponents = Array.from({ length: n - 1 }, (_, k) => seats[(viewer + 1 + k) % n]);
          opponents.forEach((p, k) => expect(p?.offset).toBe(k + 1));

          if (bp === 'phone') {
            // One row, left to right in turn order, pointing down at the table.
            expect(opponents.map((p) => p?.slot)).toEqual(Array(n - 1).fill('row'));
            expect(opponents.map((p) => p?.rowIndex)).toEqual(
              Array.from({ length: n - 1 }, (_, k) => k),
            );
            expect(opponents.every((p) => p?.pointer === 'down')).toBe(true);
          } else {
            expect(opponents.map((p) => p?.slot)).toEqual(EXPECTED[n]);
            expect(opponents.every((p) => p?.rowIndex === null)).toBe(true);
            // Pointers face the table centre.
            for (const p of opponents) {
              const want = p?.slot === 'left' ? 'right' : p?.slot === 'right' ? 'left' : 'down';
              expect(p?.pointer).toBe(want);
            }
          }
          // Slots are never shared.
          const slots = opponents.map((p) => p?.slot).filter((s) => s !== 'row');
          expect(new Set(slots).size).toBe(slots.length);
        });
      }
    }
  }

  it('tablet and desktop use the same positions', () => {
    for (const n of [2, 3, 4, 5]) {
      expect(layoutSeats(n, 1, 'tablet')).toEqual(layoutSeats(n, 1, 'desktop'));
    }
  });

  it('is pure: the same input gives the same output', () => {
    expect(layoutSeats(5, 3, 'desktop')).toEqual(layoutSeats(5, 3, 'desktop'));
  });

  it('rejects impossible tables', () => {
    expect(() => layoutSeats(1, 0, 'desktop')).toThrow(RangeError);
    expect(() => layoutSeats(6, 0, 'desktop')).toThrow(RangeError);
    expect(() => layoutSeats(3, 3, 'phone')).toThrow(RangeError);
    expect(() => layoutSeats(3, -1, 'phone')).toThrow(RangeError);
    expect(() => layoutSeats(2.5, 0, 'phone')).toThrow(RangeError);
  });
});

describe('breakpointFor', () => {
  it('splits at 768px and 1024px', () => {
    expect(breakpointFor(375)).toBe('phone');
    expect(breakpointFor(767)).toBe('phone');
    expect(breakpointFor(768)).toBe('tablet');
    expect(breakpointFor(1023)).toBe('tablet');
    expect(breakpointFor(1024)).toBe('desktop');
    expect(breakpointFor(1440)).toBe('desktop');
  });
});
