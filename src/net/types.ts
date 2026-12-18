// Realtime Database shapes for a room (BUILD_PLAN.md §3.4). No Firebase imports here.
import type { SeatId } from '../engine';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface DbMeta {
  hostUid: string;
  createdAt: number;
  status: RoomStatus;
  /** 0 until the first game starts. */
  gameNumber: number;
}

export interface DbSeat {
  kind: 'human' | 'bot';
  /** Humans only. */
  uid?: string;
  name: string;
  joinedAt: number;
  /** Humans: "bot" during takeover or after leaving. */
  controller?: 'self' | 'bot';
  /** True after an explicit Leave during a game. */
  left?: boolean;
}

export interface DbMember {
  seat: SeatId;
  name: string;
  joinedAt: number;
}

export interface DbPresence {
  online: boolean;
  lastChanged: number;
}

export type DbSeats = Partial<Record<SeatId, DbSeat>>;
export type DbPresenceMap = Record<string, DbPresence>;

/** Letters used in room codes: no I or O. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_PATTERN = /^[A-HJ-NP-Z]{4}$/;
export const MAX_SEATS = 5;
export const MIN_PLAYERS = 2;
/** House bots, in the order they take a seat. */
export const BOT_NAMES = ['Landlord', 'Barmaid', 'Old Tom', 'The Regular'] as const;

/** "abcd " → "ABCD"; null if it cannot be a room code. */
export function normaliseCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}
