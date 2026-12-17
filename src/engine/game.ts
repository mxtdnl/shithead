// Game creation and state transitions (README "Deal", "Rearranging", "Resolving a play").

import { fullDeck, rankOf, SEAT_IDS, type Card, type SeatId } from './cards';
import { randomInt, shuffle, type Rng } from './rng';
import { isLegalRank, isQuartetOnTop } from './rules';
import type { GameState, Move, PlayerState, Result, RuleErrorCode } from './types';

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

export type Source = 'hand' | 'up' | 'down' | 'none';

/**
 * The source a seat must play from (README "Card sources"): hand while it holds
 * any; upcards once the hand and stock are empty; downcards once the upcards are
 * gone too. Throws if the hand is empty while the stock still has cards, which
 * the rules never allow (every play draws back up to three).
 */
export function currentSource(state: GameState, seat: SeatId): Source {
  const p = state.players[seat];
  if (p.hand.length > 0) return 'hand';
  if (state.stock.length > 0) {
    throw new Error(`Broken state: ${seat} has an empty hand while the stock has cards.`);
  }
  if (p.up.length > 0) return 'up';
  if (p.down.some((c) => c !== null)) return 'down';
  return 'none';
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
    case 'playDown':
      return applyPlayDown(state, move.seat, move.slot);
    case 'pickup':
      return applyPickup(state, move.seat);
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
  const source = currentSource(state, seat);
  if (source === 'down' || source === 'none') {
    return fail('WRONG_SOURCE', 'Choose one of your downcards.');
  }
  const own = source === 'hand' ? player.hand : player.up;
  const rest = removeCards(own, cards);
  if (rest === null) {
    const other = [...(source === 'hand' ? player.up : player.hand), ...player.down];
    if (cards.some((c) => !own.includes(c) && other.includes(c))) {
      return fail(
        'WRONG_SOURCE',
        source === 'hand'
          ? 'Play from your hand until it is empty.'
          : 'Play from your upcards until they are gone.',
      );
    }
    return fail(
      'CARD_NOT_IN_SOURCE',
      source === 'hand'
        ? 'Those cards are not all in your hand.'
        : 'Those cards are not all upcards.',
    );
  }
  if (!isLegalRank(rank, state.pile)) {
    return fail('ILLEGAL_RANK', 'That card cannot be played on the pile.');
  }
  const newPlayer: PlayerState =
    source === 'hand' ? { ...player, hand: rest } : { ...player, up: rest };
  return ok(resolvePlay(state, seat, newPlayer, cards, source));
}

function applyPlayDown(state: GameState, seat: SeatId, slot: number): Result<GameState> {
  const turnError = checkTurn(state, seat);
  if (turnError) return turnError;
  if (currentSource(state, seat) !== 'down') {
    return fail('WRONG_SOURCE', 'Downcards come last: play your hand and upcards first.');
  }
  const player = state.players[seat];
  const card = slot === 0 || slot === 1 || slot === 2 ? player.down[slot] : undefined;
  if (card === undefined || card === null) {
    return fail('SLOT_EMPTY', 'That downcard has already been played.');
  }
  const down = [...player.down];
  down[slot] = null;
  const newPlayer: PlayerState = { ...player, down };
  if (isLegalRank(rankOf(card), state.pile)) {
    return ok(resolvePlay(state, seat, newPlayer, [card], 'down'));
  }
  // Illegal: the card goes on the pile and the player picks the whole lot up.
  const pile = [...state.pile, card];
  return ok({
    ...state,
    version: state.version + 1,
    pile: [],
    players: withPlayer(state, seat, { ...newPlayer, hand: [...newPlayer.hand, ...pile] }),
    turn: nextSeat(state.order, seat),
    last: { type: 'failedDown', seat, card, pickedUp: pile.length },
  });
}

/**
 * README "Resolving a play, in order". `player` already has the played cards
 * removed from their source.
 */
function resolvePlay(
  state: GameState,
  seat: SeatId,
  player: PlayerState,
  cards: readonly Card[],
  source: 'hand' | 'up' | 'down',
): GameState {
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
  const drew = Math.max(0, Math.min(HAND_TARGET - player.hand.length, state.stock.length));
  const newPlayer: PlayerState = {
    ...player,
    hand: [...player.hand, ...state.stock.slice(0, drew)],
  };
  const base: GameState = {
    ...state,
    version: state.version + 1,
    stock: state.stock.slice(drew),
    pile,
    burnedCount,
    players: withPlayer(state, seat, newPlayer),
    last: { type: 'play', seat, cards: [...cards], source, burned, drew },
  };
  // 4. Win check.
  if (hasNoCards(newPlayer)) return { ...base, phase: 'finished', winner: seat };
  // 5. Next turn.
  return { ...base, turn: burned ? seat : nextSeat(state.order, seat) };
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

/** Cards held by each seat in the game: hand + upcards + remaining downcards. */
export function cardCounts(state: GameState): Record<SeatId, number> {
  const counts = {} as Record<SeatId, number>;
  for (const seat of state.order) {
    const p = state.players[seat];
    counts[seat] = p.hand.length + p.up.length + p.down.filter((c) => c !== null).length;
  }
  return counts;
}

/**
 * README "End of the game": the seats holding the most cards when the game
 * ended, every tied seat included, in turn order. Empty until the game is finished.
 */
export function shitheads(state: GameState): SeatId[] {
  if (state.phase !== 'finished') return [];
  const counts = cardCounts(state);
  const most = Math.max(...state.order.map((s) => counts[s]));
  return state.order.filter((s) => counts[s] === most);
}

/**
 * README "Who goes first": a random seat for the first game; otherwise the
 * previous game's Shithead, ties broken randomly; a random seat if none of
 * them is still in `order`.
 */
export function chooseFirstSeat(opts: {
  order: readonly SeatId[];
  previousShitheads: readonly SeatId[] | null;
  rng: Rng;
}): SeatId {
  const { order, previousShitheads, rng } = opts;
  if (order.length === 0) throw new Error('chooseFirstSeat needs at least one seat.');
  const surviving = (previousShitheads ?? []).filter((s) => order.includes(s));
  const pool = surviving.length > 0 ? surviving : order;
  return pool[randomInt(rng, pool.length)] as SeatId;
}
