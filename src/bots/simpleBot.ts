// The house bot (BUILD_PLAN.md §3.7). Pure: no I/O, no clocks; randomness is injected.
// The bot sees only a BotView: the pile, the stock count, its own cards (downcards
// as unknown slots) and public card counts. Never another player's cards.

import {
  isLegalRank,
  isQuartetOnTop,
  isSpecial,
  randomInt,
  RANKS,
  rankOf,
  rankValue,
  type Card,
  type GameState,
  type Move,
  type Phase,
  type PlayerState,
  type Rank,
  type Rng,
  type SeatId,
} from '../engine';

/** Public card counts for one seat. */
export interface SeatCounts {
  readonly hand: number;
  readonly up: number;
  readonly down: number;
}

/** Everything a bot may know when it decides. */
export interface BotView {
  readonly seat: SeatId;
  readonly phase: Phase;
  readonly order: readonly SeatId[];
  readonly turn: SeatId;
  readonly pile: readonly Card[];
  readonly stockCount: number;
  readonly hand: readonly Card[];
  readonly up: readonly Card[];
  /** One flag per downcard slot: true while an (unseen) card lies there. */
  readonly down: readonly [boolean, boolean, boolean];
  /** Rearrange phase only. */
  readonly ready: boolean;
  /** Card counts for every seat in `order`, the bot's own included. */
  readonly counts: Readonly<Partial<Record<SeatId, SeatCounts>>>;
}

/** Builds the bot's view of `state` from `seat`'s chair. */
export function botView(state: GameState, seat: SeatId): BotView {
  const me = state.players[seat];
  const counts: Partial<Record<SeatId, SeatCounts>> = {};
  for (const s of state.order) {
    const p = state.players[s];
    counts[s] = {
      hand: p.hand.length,
      up: p.up.length,
      down: p.down.filter((c) => c !== null).length,
    };
  }
  return {
    seat,
    phase: state.phase,
    order: [...state.order],
    turn: state.turn,
    pile: [...state.pile],
    stockCount: state.stock.length,
    hand: [...me.hand],
    up: [...me.up],
    down: [me.down[0] != null, me.down[1] != null, me.down[2] != null],
    ready: me.ready,
    counts,
  };
}

/** Rearrange priority, best first: these go face up (§3.7). */
const REARRANGE_PRIORITY: readonly Rank[] = [
  'T',
  '2',
  '3',
  'A',
  'K',
  'Q',
  'J',
  '9',
  '8',
  '7',
  '6',
  '5',
  '4',
];

const priorityOf = (card: Card) => REARRANGE_PRIORITY.indexOf(rankOf(card));

/** The cards that should lie face up: the highest-priority cards of hand + upcards. */
function targetUp(hand: readonly Card[], up: readonly Card[]): Set<Card> {
  const pool = [...up, ...hand];
  // Stable: among equal ranks, cards already face up stay face up.
  const ranked = pool
    .map((card, i) => ({ card, i }))
    .sort((a, b) => priorityOf(a.card) - priorityOf(b.card) || a.i - b.i);
  return new Set(ranked.slice(0, up.length).map((x) => x.card));
}

/**
 * §3.7 Rearrange: from hand + upcards, place the highest-priority cards face up
 * (10, 2, 3, A, K, Q, J, 9, 8, 7, 6, 5, 4). Cards that stay where they are keep
 * their positions. Downcards and `ready` are untouched.
 */
export function chooseRearrange(player: PlayerState): PlayerState {
  const target = targetUp(player.hand, player.up);
  const incoming = player.hand.filter((c) => target.has(c));
  const outgoing = player.up.filter((c) => !target.has(c));
  let inI = 0;
  let outI = 0;
  return {
    hand: player.hand.map((c) => (target.has(c) ? (outgoing[outI++] as Card) : c)),
    up: player.up.map((c) => (target.has(c) ? c : (incoming[inI++] as Card))),
    down: [...player.down],
    ready: player.ready,
  };
}

/** Every non-empty subset of `cards`, by size and then in index order (as the engine). */
function subsets(cards: readonly Card[]): Card[][] {
  const out: Card[][] = [];
  const build = (start: number, size: number, picked: Card[]): void => {
    if (picked.length === size) {
      out.push(picked);
      return;
    }
    for (let i = start; i < cards.length; i++) build(i + 1, size, [...picked, cards[i] as Card]);
  };
  for (let size = 1; size <= cards.length; size++) build(0, size, []);
  return out;
}

/**
 * The moves open to the bot, worked out from its view alone. Matches
 * engine.legalMoves for the same seat and state, in the same order.
 */
export function botLegalMoves(view: BotView): Move[] {
  const { seat } = view;
  if (view.phase === 'rearrange') {
    if (view.ready) return [];
    const moves: Move[] = [];
    for (const handCard of view.hand) {
      for (const upCard of view.up) moves.push({ type: 'swap', seat, handCard, upCard });
    }
    moves.push({ type: 'ready', seat });
    return moves;
  }
  if (view.phase !== 'play' || view.turn !== seat) return [];

  const moves: Move[] = [];
  const cards =
    view.hand.length > 0 ? view.hand : view.stockCount === 0 && view.up.length > 0 ? view.up : null;
  if (cards) {
    for (const rank of RANKS) {
      if (!isLegalRank(rank, view.pile)) continue;
      const ofRank = cards.filter((c) => rankOf(c) === rank);
      for (const set of subsets(ofRank)) moves.push({ type: 'play', seat, cards: set });
    }
  } else if (view.stockCount === 0) {
    for (const slot of [0, 1, 2] as const) {
      if (view.down[slot]) moves.push({ type: 'playDown', seat, slot });
    }
  }
  if (view.pile.length > 0) moves.push({ type: 'pickup', seat });
  return moves;
}

type PlayMove = Extract<Move, { type: 'play' }>;

/** Chance of a random legal move instead of the preferred one (§3.7 rule 6). */
export const RANDOM_MOVE_CHANCE = 0.1;

/** Pile size at which a 10 is played before a 3 or a 2 (§3.7 rule 3). */
export const BURN_PILE_SIZE = 6;

const rankOfPlay = (m: PlayMove) => rankOf(m.cards[0] as Card);

/** The play of every card of `rank` the bot may play (the largest set of that rank). */
function allOfRank(plays: readonly PlayMove[], rank: Rank): PlayMove | undefined {
  let best: PlayMove | undefined;
  for (const m of plays) {
    if (rankOfPlay(m) === rank && (!best || m.cards.length > best.cards.length)) best = m;
  }
  return best;
}

/** A single card of `rank`, if the bot may play one. */
function oneOfRank(plays: readonly PlayMove[], rank: Rank): PlayMove | undefined {
  return plays.find((m) => rankOfPlay(m) === rank && m.cards.length === 1);
}

/** §3.7 rules 1–5, without the random move. */
export function preferredMove(view: BotView, moves: readonly Move[], rng: Rng): Move | null {
  if (moves.length === 0) return null;
  const plays = moves.filter((m): m is PlayMove => m.type === 'play');

  // 1. Complete a quartet on the pile (it burns, and the bot plays again).
  //    Most cards first, then the lowest rank.
  const quartets = plays.filter((m) => isQuartetOnTop([...view.pile, ...m.cards]));
  if (quartets.length > 0) {
    return quartets.reduce((best, m) =>
      m.cards.length > best.cards.length ||
      (m.cards.length === best.cards.length &&
        rankValue(rankOfPlay(m)) < rankValue(rankOfPlay(best)))
        ? m
        : best,
    );
  }

  // 2. All cards of the lowest legal non-special rank.
  const ordinary = plays.filter((m) => !isSpecial(rankOfPlay(m)));
  if (ordinary.length > 0) {
    const lowest = ordinary.reduce((low, m) =>
      rankValue(rankOfPlay(m)) < rankValue(rankOfPlay(low)) ? m : low,
    );
    return allOfRank(ordinary, rankOfPlay(lowest)) as PlayMove;
  }

  // 3. Only specials: a 3, then a 2, then a 10; a 10 first on a big pile.
  //    One card at a time, so the rest are kept for later.
  if (plays.length > 0) {
    const order: Rank[] = view.pile.length >= BURN_PILE_SIZE ? ['T', '3', '2'] : ['3', '2', 'T'];
    for (const rank of order) {
      const m = oneOfRank(plays, rank);
      if (m) return m;
    }
  }

  // 5. Downcards: a random slot.
  const downs = moves.filter((m) => m.type === 'playDown');
  if (downs.length > 0) return downs[randomInt(rng, downs.length)] as Move;

  // 4. Nothing to play: pick up.
  return moves.find((m) => m.type === 'pickup') ?? null;
}

/** The next swap towards chooseRearrange's layout, or Ready once there. */
function rearrangeMove(view: BotView): Move | null {
  if (view.ready) return null;
  const target = targetUp(view.hand, view.up);
  const handCard = view.hand.find((c) => target.has(c));
  const upCard = view.up.find((c) => !target.has(c));
  if (handCard && upCard) return { type: 'swap', seat: view.seat, handCard, upCard };
  return { type: 'ready', seat: view.seat };
}

/**
 * The bot's move, or null when it has nothing to do. In the rearrange phase
 * (a seat taken over before play): swap towards chooseRearrange, then Ready.
 * In play (§3.7): with probability 0.1 a random legal move; otherwise
 * quartet, lowest ordinary rank, specials, downcards, pick up.
 */
export function chooseMove(view: BotView, rng: Rng): Move | null {
  if (view.phase === 'rearrange') return rearrangeMove(view);
  const moves = botLegalMoves(view);
  if (moves.length === 0) return null;
  if (rng.next() < RANDOM_MOVE_CHANCE) return moves[randomInt(rng, moves.length)] as Move;
  return preferredMove(view, moves, rng);
}
