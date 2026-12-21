// Rooms, seats and membership (BUILD_PLAN.md §3.4–§3.6).
import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  update,
  type Database,
} from 'firebase/database';
import { SEAT_IDS, type SeatId } from '../engine';
import {
  BOT_NAMES,
  CODE_ALPHABET,
  MAX_SEATS,
  type DbMeta,
  type DbPresenceMap,
  type DbSeat,
  type DbSeats,
} from './types';

/** Who is acting: a signed-in player and the database they act on. */
export interface NetContext {
  db: Database;
  uid: string;
  name: string;
}

export type JoinRefusal = 'not-found' | 'full' | 'playing';

export type JoinResult = { ok: true; seat: SeatId } | { ok: false; reason: JoinRefusal };

export const MAX_CODE_ATTEMPTS = 10;

export const roomPath = (code: string, path = '') => `rooms/${code}${path ? `/${path}` : ''}`;

/** Four random letters from the room-code alphabet. */
export function randomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET.charAt(Math.floor(random() * CODE_ALPHABET.length));
  }
  return code;
}

/** Cryptographically random where available. */
function defaultRandom(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;
  }
  return Math.random();
}

/** Occupied seats, in seat order. */
export function occupiedSeats(seats: DbSeats | null | undefined): SeatId[] {
  return SEAT_IDS.filter((id) => seats?.[id]);
}

/** The lowest free seat, or null when the table is full. */
export function lowestFreeSeat(seats: DbSeats | null | undefined): SeatId | null {
  return SEAT_IDS.find((id) => !seats?.[id]) ?? null;
}

/** Your seat, if you hold one you have not left. */
export function seatOf(seats: DbSeats | null | undefined, uid: string): SeatId | null {
  return (
    SEAT_IDS.find(
      (id) => seats?.[id]?.kind === 'human' && seats[id]?.uid === uid && !seats[id]?.left,
    ) ?? null
  );
}

/** The first house-bot name not already at the table. */
export function nextBotName(seats: DbSeats | null | undefined): string {
  const taken = new Set(Object.values(seats ?? {}).map((s) => s?.name));
  return BOT_NAMES.find((n) => !taken.has(n)) ?? BOT_NAMES[0];
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof Error && /permission/i.test(error.message);
}

export interface CreateRoomOptions {
  /** Code generator; tests inject collisions. */
  generateCode?: () => string;
  maxAttempts?: number;
}

/**
 * Creates a room with you as host in s0: meta, seats/s0 and members/{uid} in one update.
 * Retries with a new code when one is taken (rules refuse to overwrite an existing meta).
 */
export async function createRoom(
  ctx: NetContext,
  options: CreateRoomOptions = {},
): Promise<string> {
  const generate = options.generateCode ?? (() => randomCode(defaultRandom));
  const attempts = options.maxAttempts ?? MAX_CODE_ATTEMPTS;
  for (let i = 0; i < attempts; i++) {
    const code = generate();
    const metaRef = ref(ctx.db, roomPath(code, 'meta'));
    if ((await get(metaRef)).exists()) continue;
    try {
      await update(ref(ctx.db, roomPath(code)), {
        meta: { hostUid: ctx.uid, createdAt: serverTimestamp(), status: 'lobby', gameNumber: 0 },
        'seats/s0': {
          kind: 'human',
          uid: ctx.uid,
          name: ctx.name,
          joinedAt: serverTimestamp(),
          controller: 'self',
        },
        [`members/${ctx.uid}`]: { seat: 's0', name: ctx.name, joinedAt: serverTimestamp() },
      });
      return code;
    } catch (error) {
      // Someone took the code between the read and the write: try another.
      if (isPermissionDenied(error) && (await get(metaRef)).exists()) continue;
      throw error;
    }
  }
  throw new Error(`Could not find a free room code after ${attempts} attempts.`);
}

/**
 * Resolves once the first value at a path has loaded, keeping the listener (and so the local
 * cache) until the returned function is called: a transaction then starts from real data.
 */
function warm(db: Database, path: string): Promise<() => void> {
  return new Promise((resolve, reject) => {
    let unsubscribe: (() => void) | null = null;
    let loaded = false;
    const release = () => unsubscribe?.();
    // The first value can arrive synchronously, from the cache, before onValue returns.
    unsubscribe = onValue(
      ref(db, path),
      () => {
        if (loaded) return;
        loaded = true;
        resolve(release);
      },
      (error) => reject(error),
    );
  });
}

/**
 * Joins a room in the lowest free seat, or resumes your existing seat.
 * Refuses when the room does not exist, is full or has a game in progress.
 */
export async function joinRoom(ctx: NetContext, code: string): Promise<JoinResult> {
  const meta = (await get(ref(ctx.db, roomPath(code, 'meta')))).val() as DbMeta | null;
  if (!meta) return { ok: false, reason: 'not-found' };

  const seatsPath = roomPath(code, 'seats');
  const seats = (await get(ref(ctx.db, seatsPath))).val() as DbSeats | null;
  const existing = seatOf(seats, ctx.uid);
  if (existing) {
    await ensureMember(ctx, code, existing, seats?.[existing]);
    return { ok: true, seat: existing };
  }
  if (meta.status === 'playing') return { ok: false, reason: 'playing' };
  if (occupiedSeats(seats).length >= MAX_SEATS) return { ok: false, reason: 'full' };

  // Claim the lowest free seat with a transaction on seats, so two joiners never share one.
  const release = await warm(ctx.db, seatsPath);
  let claimed: SeatId | null = null;
  let refusal: JoinRefusal | null = null;
  try {
    const result = await runTransaction(
      ref(ctx.db, seatsPath),
      (current: DbSeats | null) => {
        claimed = null;
        refusal = null;
        if (current === null) {
          refusal = 'not-found';
          return undefined;
        }
        const mine = seatOf(current, ctx.uid);
        if (mine) {
          claimed = mine;
          return undefined;
        }
        const free = lowestFreeSeat(current);
        if (!free) {
          refusal = 'full';
          return undefined;
        }
        claimed = free;
        const seat: DbSeat = {
          kind: 'human',
          uid: ctx.uid,
          name: ctx.name,
          joinedAt: serverTimestamp() as unknown as number,
          controller: 'self',
        };
        return { ...current, [free]: seat };
      },
      { applyLocally: false },
    );
    if (!result.committed && !claimed) {
      return { ok: false, reason: refusal ?? 'not-found' };
    }
  } catch (error) {
    if (!isPermissionDenied(error)) throw error;
    // Rules refuse claims while a game is on, or the room went away.
    const now = (await get(ref(ctx.db, roomPath(code, 'meta')))).val() as DbMeta | null;
    return {
      ok: false,
      reason: !now ? 'not-found' : now.status === 'playing' ? 'playing' : 'full',
    };
  } finally {
    release();
  }

  const seat = claimed as SeatId | null;
  if (!seat) return { ok: false, reason: 'not-found' };
  try {
    await ensureMember(ctx, code, seat);
  } catch (error) {
    // Give the seat back rather than leave a ghost in it.
    await remove(ref(ctx.db, roomPath(code, `seats/${seat}`))).catch(() => undefined);
    throw error;
  }
  return { ok: true, seat };
}

async function ensureMember(ctx: NetContext, code: string, seat: SeatId, current?: DbSeat) {
  const memberRef = ref(ctx.db, roomPath(code, `members/${ctx.uid}`));
  const member = (await get(memberRef).catch(() => null))?.val() as { seat?: string } | null;
  const updates: Record<string, unknown> = {};
  if (member?.seat !== seat) {
    updates[`members/${ctx.uid}`] = { seat, name: ctx.name, joinedAt: serverTimestamp() };
  }
  if (current && current.name !== ctx.name) updates[`seats/${seat}/name`] = ctx.name;
  if (Object.keys(updates).length > 0) await update(ref(ctx.db, roomPath(code)), updates);
}

/**
 * Leaves the room. In the lobby (or between games) the seat is vacated; during a game it is
 * marked left and handed to a bot. A departing host hands the room to the next human.
 *
 * Tidy-up: when the host leaves and no other human is present, the room is deleted. In the
 * lobby or between games "present" means at the table now (presence online); during a game,
 * any human still seated counts, because the game is theirs to come back to. Rooms abandoned
 * any other way (everyone closes the tab) stay in the database: they are under 10 KB each.
 */
export async function leaveRoom(ctx: NetContext, code: string): Promise<void> {
  const presenceRef = ref(ctx.db, roomPath(code, `presence/${ctx.uid}`));
  await onDisconnect(presenceRef).cancel();
  const [metaSnap, seatsSnap, presenceSnap] = await Promise.all([
    get(ref(ctx.db, roomPath(code, 'meta'))),
    get(ref(ctx.db, roomPath(code, 'seats'))),
    get(ref(ctx.db, roomPath(code, 'presence'))).catch(() => null),
  ]);
  const meta = metaSnap.val() as DbMeta | null;
  const seats = (seatsSnap.val() ?? {}) as DbSeats;
  const presence = (presenceSnap?.val() ?? {}) as DbPresenceMap;
  if (!meta) return;
  const seat = seatOf(seats, ctx.uid);
  const others = SEAT_IDS.filter(
    (id) => id !== seat && seats[id]?.kind === 'human' && !seats[id]?.left,
  ).sort((a, b) => (seats[a]?.joinedAt ?? 0) - (seats[b]?.joinedAt ?? 0) || a.localeCompare(b));
  const isHost = meta.hostUid === ctx.uid;
  const present =
    meta.status === 'playing'
      ? others
      : others.filter((id) => presence[seats[id]?.uid ?? '']?.online === true);

  if (isHost && present.length === 0) {
    await remove(ref(ctx.db, roomPath(code)));
    return;
  }

  const updates: Record<string, unknown> = {
    [`members/${ctx.uid}`]: null,
    [`presence/${ctx.uid}`]: null,
  };
  if (seat) {
    if (meta.status === 'playing') {
      updates[`seats/${seat}/left`] = true;
      updates[`seats/${seat}/controller`] = 'bot';
    } else {
      updates[`seats/${seat}`] = null;
    }
  }
  // The room passes to the longest-seated human who is here.
  const heir = present[0];
  if (isHost && heir) updates['meta/hostUid'] = seats[heir]?.uid;
  await update(ref(ctx.db, roomPath(code)), updates);
}

/** Host only: seats a house bot in the lowest free seat. Null when the table is full. */
export async function addBot(ctx: NetContext, code: string): Promise<SeatId | null> {
  const seatsPath = roomPath(code, 'seats');
  const release = await warm(ctx.db, seatsPath);
  let added: SeatId | null = null;
  try {
    await runTransaction(
      ref(ctx.db, seatsPath),
      (current: DbSeats | null) => {
        added = null;
        if (current === null) return undefined;
        const free = lowestFreeSeat(current);
        if (!free) return undefined;
        added = free;
        const seat: DbSeat = {
          kind: 'bot',
          name: nextBotName(current),
          joinedAt: serverTimestamp() as unknown as number,
        };
        return { ...current, [free]: seat };
      },
      { applyLocally: false },
    );
  } finally {
    release();
  }
  return added;
}

/** Host only: removes a bot seat. */
export async function removeBot(ctx: NetContext, code: string, seat: SeatId): Promise<void> {
  const seatRef = ref(ctx.db, roomPath(code, `seats/${seat}`));
  const current = (await get(seatRef)).val() as DbSeat | null;
  if (current?.kind !== 'bot') return;
  await remove(seatRef);
}

/** Sets meta/hostUid (host migration by the referee). */
export async function setHost(ctx: NetContext, code: string, uid: string): Promise<void> {
  await update(ref(ctx.db, roomPath(code, 'meta')), { hostUid: uid });
}
