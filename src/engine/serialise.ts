// Realtime Database serialisation (BUILD_PLAN.md §3.2 and §3.4).

import {
  formatCards,
  isCard,
  isSeatId,
  parseCard,
  parseCards,
  SEAT_IDS,
  type Card,
  type SeatId,
} from './cards';
import type { GameState, LastAction, Phase, PlayerState } from './types';

export interface DbPlayer {
  /** Concatenated cards, "" when empty. */
  hand: string;
  up: string;
  /** Always 3 slots of 2 characters; "--" = played. */
  down: string;
  ready: boolean;
}

/** The game node as written by toDb. The net layer adds updatedBy and updatedAt. */
export interface DbGame {
  version: number;
  phase: Phase;
  /** Comma-separated seats, e.g. "s0,s1,s3". */
  order: string;
  turn: SeatId;
  firstSeat: SeatId;
  stock: string;
  pile: string;
  burnedCount: number;
  /** "" when there is no winner. */
  winner: SeatId | '';
  players: Partial<Record<SeatId, DbPlayer>>;
  /** JSON of the LastAction, or "". */
  last: string;
}

const EMPTY_SLOT = '--';
const PHASES: readonly Phase[] = ['rearrange', 'play', 'finished'];

export function toDb(state: GameState): DbGame {
  const players: Partial<Record<SeatId, DbPlayer>> = {};
  for (const seat of state.order) {
    const p = state.players[seat];
    players[seat] = {
      hand: formatCards(p.hand),
      up: formatCards(p.up),
      down: p.down.map((c) => c ?? EMPTY_SLOT).join(''),
      ready: p.ready,
    };
  }
  return {
    version: state.version,
    phase: state.phase,
    order: state.order.join(','),
    turn: state.turn,
    firstSeat: state.firstSeat,
    stock: formatCards(state.stock),
    pile: formatCards(state.pile),
    burnedCount: state.burnedCount,
    winner: state.winner ?? '',
    players,
    last: state.last === null ? '' : JSON.stringify(state.last),
  };
}

function invalid(what: string): never {
  throw new Error(`Invalid game data: ${what}.`);
}

type Obj = Record<string, unknown>;

/** An object, or an array the database made from numeric keys; missing → {}. */
function asObject(value: unknown, what: string): Obj {
  if (value === undefined || value === null) return {};
  if (Array.isArray(value)) {
    const out: Obj = {};
    value.forEach((v, i) => {
      if (v !== undefined && v !== null) out[String(i)] = v;
    });
    return out;
  }
  if (typeof value === 'object') return value as Obj;
  return invalid(what);
}

/** A string; missing (the database drops "") → "". */
function asString(value: unknown, what: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') invalid(what);
  return value;
}

function asCount(value: unknown, what: string, fallback?: number): number {
  if ((value === undefined || value === null) && fallback !== undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) invalid(what);
  return value;
}

function asSeat(value: unknown, what: string): SeatId {
  if (!isSeatId(value)) invalid(what);
  return value;
}

function asCards(value: unknown, what: string): Card[] {
  const cards = parseCards(asString(value, what));
  if (cards === null) invalid(what);
  return cards;
}

function parseDown(value: unknown, what: string): (Card | null)[] {
  const text = asString(value, what) || EMPTY_SLOT.repeat(3);
  if (text.length !== 6) invalid(what);
  return [0, 2, 4].map((i) => {
    const code = text.slice(i, i + 2);
    if (code === EMPTY_SLOT) return null;
    const card = parseCard(code);
    if (card === null) invalid(what);
    return card;
  });
}

function parsePlayer(value: unknown, seat: SeatId): PlayerState {
  const p = asObject(value, `players.${seat}`);
  const ready = p.ready ?? false;
  if (typeof ready !== 'boolean') invalid(`players.${seat}.ready`);
  return {
    hand: asCards(p.hand, `players.${seat}.hand`),
    up: asCards(p.up, `players.${seat}.up`),
    down: parseDown(p.down, `players.${seat}.down`),
    ready,
  };
}

function isCardList(value: unknown): value is Card[] {
  return Array.isArray(value) && value.every(isCard);
}

function parseLast(value: unknown): LastAction | null {
  const text = asString(value, 'last');
  if (text === '') return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return invalid('last');
  }
  const a = asObject(raw, 'last');
  const count = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0;
  switch (a.type) {
    case 'play':
      if (
        isSeatId(a.seat) &&
        isCardList(a.cards) &&
        a.cards.length > 0 &&
        (a.source === 'hand' || a.source === 'up' || a.source === 'down') &&
        (a.burned === 'ten' || a.burned === 'quartet' || a.burned === null) &&
        count(a.drew)
      ) {
        return {
          type: 'play',
          seat: a.seat,
          cards: [...a.cards],
          source: a.source,
          burned: a.burned,
          drew: a.drew as number,
        };
      }
      break;
    case 'failedDown':
      if (isSeatId(a.seat) && isCard(a.card) && count(a.pickedUp)) {
        return { type: 'failedDown', seat: a.seat, card: a.card, pickedUp: a.pickedUp as number };
      }
      break;
    case 'pickup':
      if (isSeatId(a.seat) && count(a.pickedUp)) {
        return { type: 'pickup', seat: a.seat, pickedUp: a.pickedUp as number };
      }
      break;
    case 'swap':
    case 'ready':
      if (isSeatId(a.seat)) return { type: a.type, seat: a.seat };
      break;
    case 'start':
      if (isSeatId(a.firstSeat)) return { type: 'start', firstSeat: a.firstSeat };
      break;
  }
  return invalid('last');
}

/**
 * Reads a game node written by toDb. Tolerates the Realtime Database's quirks:
 * empty strings and empty objects come back as missing keys, and objects with
 * numeric keys come back as arrays. Throws on data that cannot be a game.
 */
export function fromDb(value: unknown): GameState {
  const db = asObject(value, 'game');
  const order = asString(db.order, 'order')
    .split(',')
    .filter((s) => s !== '')
    .map((s) => asSeat(s, 'order'));
  if (order.length < 2 || new Set(order).size !== order.length) invalid('order');
  const phase = db.phase;
  if (!PHASES.includes(phase as Phase)) invalid('phase');
  const turn = asSeat(db.turn, 'turn');
  const firstSeat = asSeat(db.firstSeat, 'firstSeat');
  if (!order.includes(turn) || !order.includes(firstSeat)) invalid('turn');
  const winnerText = asString(db.winner, 'winner');
  const winner = winnerText === '' ? null : asSeat(winnerText, 'winner');

  const rawPlayers = asObject(db.players, 'players');
  const players = {} as Record<SeatId, PlayerState>;
  for (const seat of order) players[seat] = parsePlayer(rawPlayers[seat], seat);
  for (const key of Object.keys(rawPlayers)) {
    if (!(SEAT_IDS as readonly string[]).includes(key)) invalid(`players.${key}`);
  }

  return {
    version: asCount(db.version, 'version'),
    phase: phase as Phase,
    order,
    turn,
    firstSeat,
    stock: asCards(db.stock, 'stock'),
    pile: asCards(db.pile, 'pile'),
    burnedCount: asCount(db.burnedCount, 'burnedCount', 0),
    players,
    last: parseLast(db.last),
    winner,
  };
}
