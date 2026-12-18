// Referee and host computation (BUILD_PLAN.md §3.6). Pure: no Firebase, no clock.
import { SEAT_IDS, type SeatId } from '../engine';
import type { DbMeta, DbPresenceMap, DbSeats } from './types';

/** How long a seat (or the host) may be offline before someone steps in (BUILD_PLAN.md §2). */
export const TAKEOVER_MS = 60_000;

interface HumanSeat {
  seat: SeatId;
  uid: string;
  joinedAt: number;
}

function humans(seats: DbSeats | null | undefined): HumanSeat[] {
  const list: HumanSeat[] = [];
  for (const seat of SEAT_IDS) {
    const s = seats?.[seat];
    if (s?.kind === 'human' && s.uid && !s.left) {
      list.push({ seat, uid: s.uid, joinedAt: s.joinedAt });
    }
  }
  return list;
}

export function isOnline(presence: DbPresenceMap | null | undefined, uid: string): boolean {
  return presence?.[uid]?.online === true;
}

/**
 * The referee: the online human with the earliest joinedAt (ties by seat order).
 * Every client computes the same answer from the same data. Null if no human is online.
 */
export function referee(
  seats: DbSeats | null | undefined,
  presence: DbPresenceMap | null | undefined,
): string | null {
  const online = humans(seats)
    .filter((h) => isOnline(presence, h.uid))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.seat.localeCompare(b.seat));
  return online[0]?.uid ?? null;
}

/**
 * How long until `uid` has been offline for `takeoverMs`: 0 if already overdue,
 * Infinity while they are online (or have never been seen).
 */
export function msUntilTakeover(
  presence: DbPresenceMap | null | undefined,
  uid: string,
  now: number,
  takeoverMs: number = TAKEOVER_MS,
): number {
  const p = presence?.[uid];
  if (!p || p.online) return Infinity;
  return Math.max(0, p.lastChanged + takeoverMs - now);
}

/**
 * Host migration: if the host has been offline for at least `takeoverMs`, or no longer
 * holds a seat, the referee takes over. Returns the new host's uid, or null for no change.
 */
export function hostMigration(
  meta: Pick<DbMeta, 'hostUid'> | null | undefined,
  seats: DbSeats | null | undefined,
  presence: DbPresenceMap | null | undefined,
  now: number,
  takeoverMs: number = TAKEOVER_MS,
): string | null {
  if (!meta) return null;
  const ref = referee(seats, presence);
  if (!ref || ref === meta.hostUid) return null;
  const hostSeated = humans(seats).some((h) => h.uid === meta.hostUid);
  if (!hostSeated) return ref;
  if (isOnline(presence, meta.hostUid)) return null;
  const p = presence?.[meta.hostUid];
  // Never seen online: count from when they would have been, i.e. treat as just gone.
  if (!p) return null;
  return msUntilTakeover(presence, meta.hostUid, now, takeoverMs) === 0 ? ref : null;
}
