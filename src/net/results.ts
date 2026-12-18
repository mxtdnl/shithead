// Game results and the room scoreboard (BUILD_PLAN.md §3.4, §3.6). Pure: no Firebase.

import { cardCounts, SEAT_IDS, shitheads, type GameState, type SeatId } from '../engine';
import type { DbSeat, DbSeats } from './types';

export interface DbResultPlayer {
  name: string;
  kind: 'human' | 'bot';
  /** Humans only. */
  uid?: string;
}

export interface DbResult {
  endedAt: number;
  winner: { seat: SeatId; name: string; uid?: string };
  /** Seat → name of everyone tied on most cards left. */
  shitheads: Partial<Record<SeatId, string>>;
  counts: Partial<Record<SeatId, number>>;
  players: Partial<Record<SeatId, DbResultPlayer>>;
}

/** results/{g1, g2, …}. */
export type DbResults = Record<string, DbResult | undefined>;

export const resultKey = (gameNumber: number) => `g${gameNumber}`;

function playerOf(seat: DbSeat | undefined, fallback: string): DbResultPlayer {
  if (!seat) return { name: fallback, kind: 'human' };
  const player: DbResultPlayer = { name: seat.name, kind: seat.kind };
  if (seat.kind === 'human' && seat.uid) player.uid = seat.uid;
  return player;
}

/**
 * The result of a finished game. `endedAt` is left for the caller (a server timestamp).
 * Throws if the game has not finished.
 */
export function buildResult(
  state: GameState,
  seats: DbSeats | null | undefined,
  endedAt: number,
): DbResult {
  if (state.phase !== 'finished' || !state.winner) {
    throw new Error('Only a finished game has a result.');
  }
  const counts = cardCounts(state);
  const players: DbResult['players'] = {};
  const countsOut: DbResult['counts'] = {};
  for (const seat of state.order) {
    players[seat] = playerOf(seats?.[seat], seat);
    countsOut[seat] = counts[seat];
  }
  const losers: DbResult['shitheads'] = {};
  for (const seat of shitheads(state)) losers[seat] = players[seat]?.name ?? seat;
  const w = players[state.winner] ?? { name: state.winner, kind: 'human' };
  const winner: DbResult['winner'] = { seat: state.winner, name: w.name };
  if (w.uid) winner.uid = w.uid;
  return { endedAt, winner, shitheads: losers, counts: countsOut, players };
}

/** Whether the seat now holds the same player it held in the result. */
function samePlayer(now: DbSeat | undefined, then: DbResultPlayer | undefined): boolean {
  if (!now || !then || now.left) return false;
  if (now.kind !== then.kind) return false;
  return now.kind === 'human' ? now.uid === then.uid : now.name === then.name;
}

/**
 * The previous game's Shitheads who are still at the table in the same seat, among `order`
 * (README › Who goes first: a Shithead who has left is ignored). Null when there is no
 * previous result, so chooseFirstSeat picks at random.
 */
export function survivingShitheads(
  result: DbResult | null | undefined,
  seats: DbSeats | null | undefined,
  order: readonly SeatId[],
): SeatId[] | null {
  if (!result) return null;
  return SEAT_IDS.filter(
    (seat) =>
      result.shitheads?.[seat] !== undefined &&
      order.includes(seat) &&
      samePlayer(seats?.[seat], result.players?.[seat]),
  );
}

export interface Score {
  /** uid for humans, "bot:{name}" for bots. */
  id: string;
  name: string;
  wins: number;
  shitheads: number;
  games: number;
}

function idOf(p: DbResultPlayer): string {
  return p.kind === 'human' && p.uid ? p.uid : `bot:${p.name}`;
}

/**
 * The room scoreboard, derived from results: wins, times Shithead and games per player
 * (uid for humans, name for bots). Most wins first, then fewest Shitheads.
 */
export function scoreboard(results: DbResults | null | undefined): Score[] {
  const rows = new Map<string, Score>();
  const keys = Object.keys(results ?? {})
    .filter((k) => /^g\d+$/.test(k))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  for (const key of keys) {
    const r = results?.[key];
    if (!r) continue;
    for (const seat of SEAT_IDS) {
      const p = r.players?.[seat];
      if (!p) continue;
      const id = idOf(p);
      const row = rows.get(id) ?? { id, name: p.name, wins: 0, shitheads: 0, games: 0 };
      row.name = p.name; // latest name wins
      row.games += 1;
      if (r.winner?.seat === seat) row.wins += 1;
      if (r.shitheads?.[seat] !== undefined) row.shitheads += 1;
      rows.set(id, row);
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.wins - a.wins ||
      a.shitheads - b.shitheads ||
      b.games - a.games ||
      a.name.localeCompare(b.name),
  );
}
