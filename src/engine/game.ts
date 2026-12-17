// Game creation and state transitions (README "Deal", "Rearranging", "Resolving a play").

import { fullDeck, rankOf, SEAT_IDS, type Card, type SeatId } from './cards';
import { shuffle, type Rng } from './rng';
import { isLegalRank, isQuartetOnTop } from './rules';
import type { GameState, LastAction, Move, PlayerState, Result, RuleErrorCode } from './types';

export interface CreateGameOptions {
  order: SeatId[];
  firstSeat: SeatId;
  rng: Rng;
  botSeats?: SeatId[];
  /** Supplied by src/bots; keeps the engine free of bot imports. */
  botRearrange?: (p: PlayerState) => PlayerState;
}

const HAND_TARGET = 3;

function fail(code: RuleErrorCode, message: string): Result<GameState> {
  return { ok: false, error: { code, message } };
}

function ok(value: GameState): Result<GameState> {
  return { ok: true, value };
}

function sameMultiset(a: readonly Card[], b: readonly Card[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((card, i) => card === y[i]);
}

function clonePlayer(p: PlayerState): PlayerState {
  return { hand: [...p.hand], up: [...p.up], down: [...p.down], ready: p.ready };
}

function validateOrder(order: readonly SeatId[], firstSeat: SeatId): void {
  if (order.length < 2 || order.length > 5) {
    throw new Error(`A game needs 2–5 seats, got ${order.length}.`);
  }
  if (new Set(order).size !== order.length || order.some((s) => !SEAT_IDS.includes(s))) {
    throw new Error(`Invalid seat order: ${order.join(',')}.`);
  }
  if (!order.includes(firstSeat)) {
    throw new Error(`First seat ${firstSeat} is not in the order.`);
  }
}

/** Applies a bot's rearrangement, checking that it only exchanged hand and upcards. */
function applyBotRearrange(
  player: PlayerState,
  rearrange: (p: PlayerState) => PlayerState,
): PlayerState {
  const result = rearrange(clonePlayer(player));
  const valid =
    result.hand.length === player.hand.length &&
    result.up.length === player.up.length &&
    sameMultiset([...result.hand, ...result.up], [...player.hand, ...player.up]) &&
    result.down.length === player.down.length &&
    result.down.every((card, i) => card === player.down[i]);
  if (!valid) {
    throw new Error('botRearrange may only exchange hand cards with upcards.');
  }
  return { hand: [...result.hand], up: [...result.up], down: [...player.down], ready: true };
}

/**
 * Shuffles a full pack and deals per README "Deal": each layer (3 downcards,
 * then 3 upcards, then 3 hand cards) is dealt one card at a time to each seat
 * in order; the rest is the stock. Bot seats are rearranged and marked ready.
 */
export function createGame(opts: CreateGameOptions): GameState {
  const { order, firstSeat, rng, botSeats = [], botRearrange } = opts;
  validateOrder(order, firstSeat);

  const deck = shuffle(fullDeck(), rng);
  let next = 0;
  const draw = (): Card => deck[next++] as Card;

  const layers: Record<SeatId, { down: Card[]; up: Card[]; hand: Card[] }> = {} as Record<
    SeatId,
    { down: Card[]; up: Card[]; hand: Card[] }
  >;
  for (const seat of order) layers[seat] = { down: [], up: [], hand: [] };
  for (const layer of ['down', 'up', 'hand'] as const) {
    for (let round = 0; round < 3; round++) {
      for (const seat of order) layers[seat][layer].push(draw());
    }
  }

  const players = {} as Record<SeatId, PlayerState>;
  for (const seat of order) {
    const dealt: PlayerState = { ...layers[seat], ready: false };
    players[seat] = botSeats.includes(seat)
      ? botRearrange
        ? applyBotRearrange(dealt, botRearrange)
        : { ...dealt, ready: true }
      : dealt;
  }

  const state: GameState = {
    version: 1,
    phase: 'rearrange',
    order: [...order],
    turn: firstSeat,
    firstSeat,
    stock: deck.slice(next),
    pile: [],
    burnedCount: 0,
    players,
    last: null,
    winner: null,
  };
  return order.every((s) => players[s].ready) ? startPlay(state) : state;
}

function startPlay(state: GameState): GameState {
  return {
    ...state,
    phase: 'play',
    turn: state.firstSeat,
    last: { type: 'start', firstSeat: state.firstSeat },
  };
}

function withPlayer(state: GameState, seat: SeatId, player: PlayerState): GameState['players'] {
  return { ...state.players, [seat]: player };
}

function nextSeat(order: readonly SeatId[], seat: SeatId): SeatId {
  return order[(order.indexOf(seat) + 1) % order.length] as SeatId;
}

function hasNoCards(p: PlayerState): boolean {
  return p.hand.length === 0 && p.up.length === 0 && p.down.every((c) => c === null);
}

/** Removes `cards` from `from`, one occurrence each; null if any is missing. */
function removeCards(from: readonly Card[], cards: readonly Card[]): Card[] | null {
  const rest = [...from];
  for (const card of cards) {
    const i = rest.indexOf(card);
    if (i === -1) return null;
    rest.splice(i, 1);
  }
  return rest;
}

/** Applies a move. Never mutates `state`; on success returns a new state with version + 1. */
export function applyMove(state: GameState, move: Move): Result<GameState> {
  if (!state.order.includes(move.seat)) {
    return fail('UNKNOWN_SEAT', `Seat ${move.seat} is not in this game.`);
  }
  switch (move.type) {
    case 'swap':
      return applySwap(state, move);
    case 'ready':
      return applyReady(state, move.seat);
    case 'play':
      return applyPlay(state, move.seat, move.cards);
    case 'pickup':
      return applyPickup(state, move.seat);
    case 'playDown':
      if (state.phase !== 'play') return fail('WRONG_PHASE', 'The game is not in play.');
      return fail('WRONG_SOURCE', 'Playing downcards is not supported yet.');
  }
}

function applySwap(state: GameState, move: Extract<Move, { type: 'swap' }>): Result<GameState> {
  if (state.phase !== 'rearrange')
    return fail('WRONG_PHASE', 'Swaps are only allowed before play.');
  const player = state.players[move.seat];
  if (player.ready) return fail('ALREADY_READY', 'You are already ready.');
  const hi = player.hand.indexOf(move.handCard);
  const ui = player.up.indexOf(move.upCard);
  if (hi === -1) return fail('CARD_NOT_IN_SOURCE', `${move.handCard} is not in your hand.`);
  if (ui === -1) return fail('CARD_NOT_IN_SOURCE', `${move.upCard} is not one of your upcards.`);
  const hand = [...player.hand];
  const up = [...player.up];
  hand[hi] = move.upCard;
  up[ui] = move.handCard;
  return ok({
    ...state,
    version: state.version + 1,
    players: withPlayer(state, move.seat, { ...player, hand, up }),
    last: { type: 'swap', seat: move.seat },
  });
}

function applyReady(state: GameState, seat: SeatId): Result<GameState> {
  if (state.phase !== 'rearrange') return fail('WRONG_PHASE', 'The game has already started.');
  const player = state.players[seat];
  if (player.ready) return fail('ALREADY_READY', 'You are already ready.');
  const readied: GameState = {
    ...state,
    version: state.version + 1,
    players: withPlayer(state, seat, { ...player, ready: true }),
    last: { type: 'ready', seat },
  };
  return ok(state.order.every((s) => readied.players[s].ready) ? startPlay(readied) : readied);
}

function checkTurn(state: GameState, seat: SeatId): Result<GameState> | null {
  if (state.phase !== 'play') return fail('WRONG_PHASE', 'The game is not in play.');
  if (state.turn !== seat) return fail('NOT_YOUR_TURN', 'It is not your turn.');
  return null;
}

function applyPlay(state: GameState, seat: SeatId, cards: readonly Card[]): Result<GameState> {
  const turnError = checkTurn(state, seat);
  if (turnError) return turnError;
  if (cards.length === 0) return fail('EMPTY_PLAY', 'Choose at least one card.');
  const rank = rankOf(cards[0] as Card);
  if (cards.some((c) => rankOf(c) !== rank)) {
    return fail('MIXED_RANKS', 'All cards in a play must be the same rank.');
  }
  const player = state.players[seat];
  // Session 2 supports the hand source only; upcards and downcards arrive in Session 3.
  if (player.hand.length === 0) {
    return fail('WRONG_SOURCE', 'Playing upcards is not supported yet.');
  }
  const hand = removeCards(player.hand, cards);
  if (hand === null) return fail('CARD_NOT_IN_SOURCE', 'Those cards are not all in your hand.');
  if (!isLegalRank(rank, state.pile)) {
    return fail('ILLEGAL_RANK', 'That card cannot be played on the pile.');
  }

  // 1. Place the cards.
  let pile = [...state.pile, ...cards];
  // 2. Burn check.
  const burned: 'ten' | 'quartet' | null = cards.some((c) => rankOf(c) === 'T')
    ? 'ten'
    : isQuartetOnTop(pile)
      ? 'quartet'
      : null;
  let burnedCount = state.burnedCount;
  if (burned) {
    burnedCount += pile.length;
    pile = [];
  }
  // 3. Draw.
  const drew = Math.max(0, Math.min(HAND_TARGET - hand.length, state.stock.length));
  const newHand = [...hand, ...state.stock.slice(0, drew)];
  const stock = state.stock.slice(drew);
  const newPlayer: PlayerState = { ...player, hand: newHand };

  const last: LastAction = { type: 'play', seat, cards: [...cards], source: 'hand', burned, drew };
  const base: GameState = {
    ...state,
    version: state.version + 1,
    stock,
    pile,
    burnedCount,
    players: withPlayer(state, seat, newPlayer),
    last,
  };
  // 4. Win check.
  if (hasNoCards(newPlayer)) return ok({ ...base, phase: 'finished', winner: seat });
  // 5. Next turn.
  return ok({ ...base, turn: burned ? seat : nextSeat(state.order, seat) });
}

function applyPickup(state: GameState, seat: SeatId): Result<GameState> {
  const turnError = checkTurn(state, seat);
  if (turnError) return turnError;
  if (state.pile.length === 0) return fail('EMPTY_PILE_PICKUP', 'There is nothing to pick up.');
  const player = state.players[seat];
  return ok({
    ...state,
    version: state.version + 1,
    pile: [],
    players: withPlayer(state, seat, { ...player, hand: [...player.hand, ...state.pile] }),
    turn: nextSeat(state.order, seat),
    last: { type: 'pickup', seat, pickedUp: state.pile.length },
  });
}
