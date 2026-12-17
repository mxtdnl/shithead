/**
 * Where each seat sits around the table (DESIGN_STYLE.md §2.1). Pure.
 * The viewer is always at the bottom; opponents follow clockwise, which,
 * seen from the viewer's chair, runs left → top → right.
 */

export type Breakpoint = 'phone' | 'tablet' | 'desktop';

export type SeatSlot = 'bottom' | 'left' | 'top-left' | 'top' | 'top-right' | 'right' | 'row';

/** Which way the turn pointer faces: towards the table centre. */
export type PointerDirection = 'up' | 'down' | 'left' | 'right';

export interface SeatPosition {
  /** Seat index in turn order. */
  seat: number;
  /** Clockwise steps from the viewer: 0 is the viewer. */
  offset: number;
  slot: SeatSlot;
  /** Phone only: position in the opponents' row, left to right. Otherwise null. */
  rowIndex: number | null;
  pointer: PointerDirection;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;

/** Opponent slots by player count, clockwise from the viewer (DESIGN_STYLE.md §2.1). */
const OPPONENT_SLOTS: Readonly<Record<number, readonly SeatSlot[]>> = {
  2: ['top'],
  3: ['top-left', 'top-right'],
  4: ['left', 'top', 'right'],
  5: ['left', 'top-left', 'top-right', 'right'],
};

const POINTERS: Readonly<Record<SeatSlot, PointerDirection>> = {
  bottom: 'up',
  left: 'right',
  'top-left': 'down',
  top: 'down',
  'top-right': 'down',
  right: 'left',
  row: 'down',
};

/** Layout breakpoints, matching --bp-md (768px) and --bp-lg (1024px). */
export function breakpointFor(width: number): Breakpoint {
  if (width < 768) return 'phone';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/** Positions for every seat, indexed by seat. */
export function layoutSeats(
  playerCount: number,
  viewerSeatIndex: number,
  breakpoint: Breakpoint,
): SeatPosition[] {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new RangeError(`playerCount must be ${MIN_PLAYERS}–${MAX_PLAYERS}, got ${playerCount}`);
  }
  if (!Number.isInteger(viewerSeatIndex) || viewerSeatIndex < 0 || viewerSeatIndex >= playerCount) {
    throw new RangeError(`viewerSeatIndex must be 0–${playerCount - 1}, got ${viewerSeatIndex}`);
  }
  const slots = OPPONENT_SLOTS[playerCount] ?? [];
  return Array.from({ length: playerCount }, (_, seat) => {
    const offset = (seat - viewerSeatIndex + playerCount) % playerCount;
    if (offset === 0) return { seat, offset, slot: 'bottom', rowIndex: null, pointer: 'up' };
    if (breakpoint === 'phone') {
      return { seat, offset, slot: 'row', rowIndex: offset - 1, pointer: 'down' };
    }
    const slot = slots[offset - 1] ?? 'top';
    return { seat, offset, slot, rowIndex: null, pointer: POINTERS[slot] };
  });
}
