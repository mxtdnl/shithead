// Motion cues from state.last diffs (DESIGN_STYLE.md §11).

import type { GameState, SeatId } from '../../engine';
import type { MotionCue } from '../../ui';

let nextId = 1;

/** The downcard slot that emptied between two states, or -1. */
function emptiedSlot(prev: GameState, next: GameState, seat: SeatId): number {
  const before = prev.players[seat]?.down ?? [];
  const after = next.players[seat]?.down ?? [];
  return before.findIndex((card, i) => card !== null && after[i] === null);
}

/**
 * How to animate the change from `prev` to `next`, or null for no motion.
 * Seat numbers are indexes into `next.order`, as TableScene expects.
 */
export function cueFor(prev: GameState | null, next: GameState): MotionCue | null {
  const last = next.last;
  if (!prev || !last || next.version <= prev.version) return null;
  if (next.order.join() !== prev.order.join()) return null;
  const seatOf = (seat: SeatId) => next.order.indexOf(seat);
  const id = nextId++;
  switch (last.type) {
    case 'play': {
      const seat = seatOf(last.seat);
      if (last.burned) return { id, kind: 'burn', seat, quartet: last.burned === 'quartet' };
      if (last.source === 'down') {
        const slot = emptiedSlot(prev, next, last.seat);
        const card = last.cards[0];
        if (slot >= 0 && card) return { id, kind: 'flip', seat, slot, card, failed: false };
      }
      return { id, kind: 'play', seat };
    }
    case 'failedDown': {
      const slot = emptiedSlot(prev, next, last.seat);
      return slot >= 0
        ? { id, kind: 'flip', seat: seatOf(last.seat), slot, card: last.card, failed: true }
        : { id, kind: 'pickup', seat: seatOf(last.seat) };
    }
    case 'pickup':
      return { id, kind: 'pickup', seat: seatOf(last.seat) };
    case 'swap':
      // Nothing is drawn; the two cards slide to their new places.
      return { id, kind: 'draw', seat: seatOf(last.seat), count: 0 };
    default:
      return null;
  }
}
