import { describe, expect, it } from 'vitest';
import { fullDeck, rankValue, rankOf, type Card, type SeatId } from './cards';
import { applyMove, createGame } from './game';
import { createRng, shuffle } from './rng';
import { deepFreeze, player, playState } from './testUtils';
import type { GameState, Move, PlayerState, RuleErrorCode } from './types';

const SEATS: SeatId[] = ['s0', 's1', 's2', 's3', 's4'];

function apply(state: GameState, move: Move): GameState {
  const result = applyMove(state, move);
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return deepFreeze(result.value);
}

function expectError(state: GameState, move: Move, code: RuleErrorCode): void {
  const result = applyMove(state, move);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.code).toBe(code);
    expect(result.error.message).not.toBe('');
  }
}

function allCards(state: GameState): Card[] {
  const cards: Card[] = [...state.stock, ...state.pile];
  for (const seat of state.order) {
    const p = state.players[seat];
    cards.push(...p.hand, ...p.up, ...p.down.filter((c): c is Card => c !== null));
  }
  return cards;
}

function newGame(n: number, seed = 1, extra: Partial<Parameters<typeof createGame>[0]> = {}) {
  const order = SEATS.slice(0, n);
  return deepFreeze(
    createGame({ order, firstSeat: order[0] as SeatId, rng: createRng(seed), ...extra }),
  );
}

describe('deal', () => {
  it.each([2, 3, 4, 5])(
    '%i players: 52 cards conserved, no duplicates, 3/3/3 each, rest in stock',
    (n) => {
      const game = newGame(n);
      const cards = allCards(game);
      expect(cards).toHaveLength(52);
      expect([...cards].sort()).toEqual(fullDeck().sort());
      for (const seat of game.order) {
        const p = game.players[seat];
        expect(p.hand).toHaveLength(3);
        expect(p.up).toHaveLength(3);
        expect(p.down).toHaveLength(3);
        expect(p.down.every((c) => c !== null)).toBe(true);
        expect(p.ready).toBe(false);
      }
      expect(game.stock).toHaveLength(52 - 9 * n);
      expect(Object.keys(game.players).sort()).toEqual([...game.order].sort());
    },
  );

  it('starts in the rearrange phase at version 1 with an empty pile', () => {
    const game = newGame(3);
    expect(game).toMatchObject({
      version: 1,
      phase: 'rearrange',
      order: ['s0', 's1', 's2'],
      firstSeat: 's0',
      turn: 's0',
      pile: [],
      burnedCount: 0,
      last: null,
      winner: null,
    });
  });

  it('a seeded rng deals reproducibly; different seeds deal differently', () => {
    expect(newGame(4, 123)).toEqual(newGame(4, 123));
    expect(newGame(4, 123)).not.toEqual(newGame(4, 124));
  });

  it('deals downcards, then upcards, then hand cards, one at a time round the table', () => {
    const deck = shuffle(fullDeck(), createRng(5));
    const game = newGame(2, 5);
    const at = (...idx: number[]) => idx.map((i) => deck[i]);
    expect(game.players.s0.down).toEqual(at(0, 2, 4));
    expect(game.players.s1.down).toEqual(at(1, 3, 5));
    expect(game.players.s0.up).toEqual(at(6, 8, 10));
    expect(game.players.s1.up).toEqual(at(7, 9, 11));
    expect(game.players.s0.hand).toEqual(at(12, 14, 16));
    expect(game.players.s1.hand).toEqual(at(13, 15, 17));
    expect(game.stock).toEqual(deck.slice(18));
  });

  it.each([
    [['s0'], 's0'],
    [SEATS.concat(['s0']), 's0'],
    [['s0', 's0'], 's0'],
    [['s0', 's1'], 's2'],
    [['s0', 'x9'], 's0'],
  ] as [SeatId[], SeatId][])('rejects an invalid seating %j (first %s)', (order, firstSeat) => {
    expect(() => createGame({ order, firstSeat, rng: createRng(1) })).toThrow();
  });

  it('bot seats are ready immediately with their chosen rearrangement', () => {
    const game = newGame(3, 8, {
      botSeats: ['s1'],
      botRearrange: (p: PlayerState) => {
        const all = [...p.hand, ...p.up].sort(
          (a, b) => rankValue(rankOf(b)) - rankValue(rankOf(a)),
        );
        return { ...p, up: all.slice(0, 3), hand: all.slice(3) };
      },
    });
    const bot = game.players.s1;
    expect(bot.ready).toBe(true);
    expect(game.players.s0.ready).toBe(false);
    expect(game.phase).toBe('rearrange');
    const lowestUp = Math.min(...bot.up.map((c) => rankValue(rankOf(c))));
    const highestHand = Math.max(...bot.hand.map((c) => rankValue(rankOf(c))));
    expect(lowestUp).toBeGreaterThanOrEqual(highestHand);
    expect(allCards(game)).toHaveLength(52);
  });

  it('bot seats without a rearrange callback keep their deal and are ready', () => {
    const plain = newGame(2, 4);
    const withBot = newGame(2, 4, { botSeats: ['s1'] });
    expect(withBot.players.s1).toEqual({ ...plain.players.s1, ready: true });
  });

  it('rejects a bot rearrangement that does more than swap hand and upcards', () => {
    const cheat = (p: PlayerState): PlayerState => ({ ...p, up: ['AS', 'AH', 'AD'] });
    const dropDown = (p: PlayerState): PlayerState => ({ ...p, down: [null, null, null] });
    expect(() => newGame(2, 1, { botSeats: ['s1'], botRearrange: cheat })).toThrow();
    expect(() => newGame(2, 1, { botSeats: ['s1'], botRearrange: dropDown })).toThrow();
  });

  it('starts play at once when every seat is a bot', () => {
    const game = newGame(2, 1, { botSeats: ['s0', 's1'] });
    expect(game.phase).toBe('play');
    expect(game.last).toEqual({ type: 'start', firstSeat: 's0' });
  });
});

describe('rearranging', () => {
  it('swaps one hand card with one upcard, any number of times', () => {
    let game = newGame(2);
    const { hand, up } = game.players.s0;
    game = apply(game, {
      type: 'swap',
      seat: 's0',
      handCard: hand[0] as Card,
      upCard: up[2] as Card,
    });
    expect(game.players.s0.hand).toEqual([up[2], hand[1], hand[2]]);
    expect(game.players.s0.up).toEqual([up[0], up[1], hand[0]]);
    expect(game.last).toEqual({ type: 'swap', seat: 's0' });
    expect(game.version).toBe(2);
    game = apply(game, {
      type: 'swap',
      seat: 's0',
      handCard: up[2] as Card,
      upCard: hand[0] as Card,
    });
    expect(game.players.s0.hand).toEqual(hand);
    expect(game.players.s0.up).toEqual(up);
    expect(game.version).toBe(3);
  });

  it('rejects swapping cards that are not in the hand or upcards', () => {
    const game = newGame(2);
    const { hand, up } = game.players.s0;
    const other = game.players.s1.hand[0] as Card;
    expectError(
      game,
      { type: 'swap', seat: 's0', handCard: other, upCard: up[0] as Card },
      'CARD_NOT_IN_SOURCE',
    );
    expectError(
      game,
      { type: 'swap', seat: 's0', handCard: hand[0] as Card, upCard: other },
      'CARD_NOT_IN_SOURCE',
    );
    expectError(
      game,
      { type: 'swap', seat: 's0', handCard: up[0] as Card, upCard: hand[0] as Card },
      'CARD_NOT_IN_SOURCE',
    );
  });

  it('rejects swaps and a second ready after the seat is ready', () => {
    const game = apply(newGame(2), { type: 'ready', seat: 's0' });
    const { hand, up } = game.players.s0;
    expect(game.players.s0.ready).toBe(true);
    expect(game.phase).toBe('rearrange');
    expect(game.last).toEqual({ type: 'ready', seat: 's0' });
    expectError(
      game,
      { type: 'swap', seat: 's0', handCard: hand[0] as Card, upCard: up[0] as Card },
      'ALREADY_READY',
    );
    expectError(game, { type: 'ready', seat: 's0' }, 'ALREADY_READY');
  });

  it('play begins with the first seat when every seat is ready', () => {
    let game = deepFreeze(
      createGame({ order: ['s0', 's1', 's2'], firstSeat: 's1', rng: createRng(2) }),
    );
    game = apply(game, { type: 'ready', seat: 's2' });
    game = apply(game, { type: 'ready', seat: 's0' });
    expect(game.phase).toBe('rearrange');
    game = apply(game, { type: 'ready', seat: 's1' });
    expect(game.phase).toBe('play');
    expect(game.turn).toBe('s1');
    expect(game.last).toEqual({ type: 'start', firstSeat: 's1' });
    expect(game.version).toBe(4);
  });

  it('rejects play moves before play, and swaps or ready after it starts', () => {
    const rearranging = newGame(2);
    expectError(
      rearranging,
      { type: 'play', seat: 's0', cards: [rearranging.players.s0.hand[0] as Card] },
      'WRONG_PHASE',
    );
    expectError(rearranging, { type: 'pickup', seat: 's0' }, 'WRONG_PHASE');
    expectError(rearranging, { type: 'playDown', seat: 's0', slot: 0 }, 'WRONG_PHASE');
    const playing = playState({});
    expectError(playing, { type: 'ready', seat: 's0' }, 'WRONG_PHASE');
    expectError(playing, { type: 'swap', seat: 's0', handCard: '4C', upCard: '8C' }, 'WRONG_PHASE');
  });

  it('rejects moves for a seat that is not in the game', () => {
    expectError(newGame(2), { type: 'ready', seat: 's3' }, 'UNKNOWN_SEAT');
    expectError(playState({}), { type: 'pickup', seat: 's4' }, 'UNKNOWN_SEAT');
  });
});

describe('playing from the hand', () => {
  it('places the cards, passes the turn and records the play', () => {
    const state = playState({ pile: ['4H'], players: { s0: player(['9C', '9D', 'KC', '5D']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C', '9D'] });
    expect(next.pile).toEqual(['4H', '9C', '9D']);
    expect(next.players.s0.hand).toEqual(['KC', '5D']);
    expect(next.turn).toBe('s1');
    expect(next.version).toBe(state.version + 1);
    expect(next.last).toEqual({
      type: 'play',
      seat: 's0',
      cards: ['9C', '9D'],
      source: 'hand',
      burned: null,
      drew: 0,
    });
  });

  it.each<[string, GameState, Move, RuleErrorCode]>([
    ['not your turn', playState({}), { type: 'play', seat: 's1', cards: ['4C'] }, 'NOT_YOUR_TURN'],
    ['an empty play', playState({}), { type: 'play', seat: 's0', cards: [] }, 'EMPTY_PLAY'],
    [
      'mixed ranks',
      playState({ players: { s0: player(['4C', '4D', '5C']) } }),
      { type: 'play', seat: 's0', cards: ['4C', '5C'] },
      'MIXED_RANKS',
    ],
    [
      'a card not in hand',
      playState({}),
      { type: 'play', seat: 's0', cards: ['4D'] },
      'CARD_NOT_IN_SOURCE',
    ],
    [
      'an upcard while holding a hand',
      playState({}),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'CARD_NOT_IN_SOURCE',
    ],
    [
      'the same card twice',
      playState({}),
      { type: 'play', seat: 's0', cards: ['4C', '4C'] },
      'CARD_NOT_IN_SOURCE',
    ],
    [
      'a hand card with a matching upcard',
      playState({ players: { s0: player(['8D'], ['8C']) } }),
      { type: 'play', seat: 's0', cards: ['8D', '8C'] },
      'CARD_NOT_IN_SOURCE',
    ],
    [
      'a rank too low',
      playState({ pile: ['9H'] }),
      { type: 'play', seat: 's0', cards: ['4C'] },
      'ILLEGAL_RANK',
    ],
    [
      'an 8 on a 7',
      playState({ pile: ['7H'], players: { s0: player(['8D']) } }),
      { type: 'play', seat: 's0', cards: ['8D'] },
      'ILLEGAL_RANK',
    ],
    [
      'an upcard with an empty hand (Session 3)',
      playState({ players: { s0: player([], ['8C']) } }),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'WRONG_SOURCE',
    ],
    [
      'a downcard (Session 3)',
      playState({}),
      { type: 'playDown', seat: 's0', slot: 0 },
      'WRONG_SOURCE',
    ],
  ])('rejects %s', (_label, state, move, code) => {
    expectError(state, move, code);
  });
});

describe('10 — burn', () => {
  it.each<[string, Card[]]>([
    ['an empty pile', []],
    ['a 7', ['5C', '7H']],
    ['an ace', ['AH']],
    ['3s over a king', ['KH', '3C', '3D']],
  ])(
    'burns from %s; the same player plays again; burnedCount counts every card',
    (_label, pile) => {
      const state = playState({
        pile,
        burnedCount: 5,
        players: { s0: player(['TC', '4D', '5D']) },
      });
      const next = apply(state, { type: 'play', seat: 's0', cards: ['TC'] });
      expect(next.pile).toEqual([]);
      expect(next.burnedCount).toBe(5 + pile.length + 1);
      expect(next.turn).toBe('s0');
      expect(next.last).toMatchObject({ type: 'play', burned: 'ten' });
    },
  );

  it('two 10s together burn as one', () => {
    const state = playState({ pile: ['9C'], players: { s0: player(['TC', 'TD', '4D']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['TC', 'TD'] });
    expect(next.burnedCount).toBe(3);
    expect(next.turn).toBe('s0');
  });
});

describe('quartet — burn', () => {
  it('four of a kind in a single play burns', () => {
    const state = playState({
      pile: ['5C'],
      players: { s0: player(['9C', '9D', '9H', '9S', '4D']) },
    });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C', '9D', '9H', '9S'] });
    expect(next.pile).toEqual([]);
    expect(next.burnedCount).toBe(5);
    expect(next.turn).toBe('s0');
    expect(next.last).toMatchObject({ burned: 'quartet' });
  });

  it('a quartet built over several turns by different players burns', () => {
    let state = playState({
      order: ['s0', 's1', 's2'],
      players: {
        s0: player(['8C', '8D', 'KC']),
        s1: player(['8H', 'QC', 'QD']),
        s2: player(['8S', 'JC', 'JD']),
      },
    });
    state = apply(state, { type: 'play', seat: 's0', cards: ['8C', '8D'] });
    state = apply(state, { type: 'play', seat: 's1', cards: ['8H'] });
    expect(state.pile).toHaveLength(3);
    state = apply(state, { type: 'play', seat: 's2', cards: ['8S'] });
    expect(state.pile).toEqual([]);
    expect(state.burnedCount).toBe(4);
    expect(state.turn).toBe('s2');
    expect(state.last).toMatchObject({ seat: 's2', burned: 'quartet' });
  });

  it('8, 8, 3, 8 plus another 8 does not burn: a 3 breaks the run', () => {
    const state = playState({
      pile: ['8C', '8D', '3C', '8H'],
      players: { s0: player(['8S', '4D']) },
    });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['8S'] });
    expect(next.pile).toEqual(['8C', '8D', '3C', '8H', '8S']);
    expect(next.burnedCount).toBe(0);
    expect(next.turn).toBe('s1');
  });

  it('four 3s burn', () => {
    const state = playState({
      pile: ['KC', '3C', '3D'],
      players: { s0: player(['3H', '3S', '4D']) },
    });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['3H', '3S'] });
    expect(next.pile).toEqual([]);
    expect(next.burnedCount).toBe(5);
    expect(next.turn).toBe('s0');
  });

  it('four 7s burn', () => {
    const state = playState({ pile: ['7C', '7D', '7H'], players: { s0: player(['7S', '4D']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['7S'] });
    expect(next.pile).toEqual([]);
    expect(next.last).toMatchObject({ burned: 'quartet' });
  });

  it('four 2s burn', () => {
    const state = playState({ pile: ['2C', '2D'], players: { s0: player(['2H', '2S', '4D']) } });
    expect(apply(state, { type: 'play', seat: 's0', cards: ['2H', '2S'] }).pile).toEqual([]);
  });
});

describe('drawing', () => {
  it('draws up to three from the top of the stock', () => {
    const state = playState({
      stock: ['QH', 'KH', 'AH', '5S'],
      players: { s0: player(['9C', '9D', '4D']) },
    });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C', '9D'] });
    expect(next.players.s0.hand).toEqual(['4D', 'QH', 'KH']);
    expect(next.stock).toEqual(['AH', '5S']);
    expect(next.last).toMatchObject({ drew: 2 });
  });

  it('draws what is left when the stock has fewer cards than needed', () => {
    const state = playState({ stock: ['QH'], players: { s0: player(['9C', '9D', '9H']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C', '9D', '9H'] });
    expect(next.players.s0.hand).toEqual(['QH']);
    expect(next.stock).toEqual([]);
    expect(next.last).toMatchObject({ drew: 1 });
  });

  it('does not draw when the hand still holds three or more', () => {
    const state = playState({ stock: ['QH'], players: { s0: player(['9C', '4D', '5D', '6D']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C'] });
    expect(next.players.s0.hand).toEqual(['4D', '5D', '6D']);
    expect(next.stock).toEqual(['QH']);
    expect(next.last).toMatchObject({ drew: 0 });
  });

  it('draws after a burn, before playing again', () => {
    const state = playState({ stock: ['QH', 'KH'], players: { s0: player(['TC', '4D', '5D']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['TC'] });
    expect(next.players.s0.hand).toEqual(['4D', '5D', 'QH']);
    expect(next.turn).toBe('s0');
  });
});

describe('picking up', () => {
  it('moves the whole pile into the hand and ends the turn', () => {
    const state = playState({
      pile: ['4H', '9S', '3C'],
      stock: ['QH'],
      players: { s0: player(['5D']) },
    });
    const next = apply(state, { type: 'pickup', seat: 's0' });
    expect(next.pile).toEqual([]);
    expect(next.players.s0.hand).toEqual(['5D', '4H', '9S', '3C']);
    expect(next.stock).toEqual(['QH']);
    expect(next.turn).toBe('s1');
    expect(next.version).toBe(state.version + 1);
    expect(next.last).toEqual({ type: 'pickup', seat: 's0', pickedUp: 3 });
  });

  it('is allowed even when a legal play exists', () => {
    const state = playState({ pile: ['4H'] });
    expect(applyMove(state, { type: 'pickup', seat: 's0' }).ok).toBe(true);
  });

  it('is rejected on an empty pile', () => {
    expectError(playState({}), { type: 'pickup', seat: 's0' }, 'EMPTY_PILE_PICKUP');
  });

  it('is rejected out of turn', () => {
    expectError(playState({ pile: ['4H'] }), { type: 'pickup', seat: 's1' }, 'NOT_YOUR_TURN');
  });
});

describe('turn order', () => {
  it.each([2, 3, 4, 5])('passes clockwise and wraps around with %i seats', (n) => {
    const order = SEATS.slice(0, n);
    const players: Partial<Record<SeatId, PlayerState>> = {};
    for (const seat of order) players[seat] = player(['2C', '2D', '2H']);
    let state = playState({ order, players, pile: ['4S'] });
    const seen: SeatId[] = [];
    for (let i = 0; i < n + 1; i++) {
      seen.push(state.turn);
      state = apply(state, { type: 'pickup', seat: state.turn });
      state = deepFreeze({ ...state, pile: ['4S'] });
    }
    expect(seen).toEqual([...order, order[0]]);
  });

  it('respects a non-sequential seat order', () => {
    const order: SeatId[] = ['s3', 's0', 's4'];
    let state = playState({ order, pile: ['4S'] });
    const seen: SeatId[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(state.turn);
      state = deepFreeze({ ...apply(state, { type: 'pickup', seat: state.turn }), pile: ['4S'] });
    }
    expect(seen).toEqual(['s3', 's0', 's4', 's3']);
  });
});

describe('win check (placeholder until Session 3)', () => {
  it('a player with no cards anywhere after a play wins and the game ends', () => {
    const state = playState({ players: { s0: player(['9C']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['9C'] });
    expect(next.phase).toBe('finished');
    expect(next.winner).toBe('s0');
    expectError(next, { type: 'play', seat: 's1', cards: ['4C'] }, 'WRONG_PHASE');
    expectError(next, { type: 'pickup', seat: 's0' }, 'WRONG_PHASE');
  });

  it('a final 10 wins rather than playing again', () => {
    const state = playState({ pile: ['KC'], players: { s0: player(['TC']) } });
    const next = apply(state, { type: 'play', seat: 's0', cards: ['TC'] });
    expect(next.phase).toBe('finished');
    expect(next.winner).toBe('s0');
    expect(next.burnedCount).toBe(2);
  });

  it('emptying the hand with upcards or downcards left does not win', () => {
    const withUp = playState({ players: { s0: player(['9C'], ['4D']) } });
    expect(apply(withUp, { type: 'play', seat: 's0', cards: ['9C'] }).phase).toBe('play');
    const withDown = playState({ players: { s0: player(['9C'], [], [null, '4D', null]) } });
    expect(apply(withDown, { type: 'play', seat: 's0', cards: ['9C'] }).phase).toBe('play');
  });
});

describe('purity', () => {
  it('never mutates the input state (inputs are deep-frozen) and conserves cards', () => {
    let state = newGame(4, 77);
    const snapshot = structuredClone(state);
    for (const seat of state.order) state = apply(state, { type: 'ready', seat });
    expect(newGame(4, 77)).toEqual(snapshot);
    // Play a few dozen moves: lowest legal hand card, else pick up.
    for (let i = 0; i < 60 && state.phase === 'play'; i++) {
      const before = structuredClone(state);
      const hand = state.players[state.turn].hand;
      if (hand.length === 0) break;
      const move: Move =
        state.pile.length > 0 && i % 7 === 6
          ? { type: 'pickup', seat: state.turn }
          : { type: 'play', seat: state.turn, cards: [hand[0] as Card] };
      const result = applyMove(state, move);
      expect(state).toEqual(before);
      const next = result.ok ? result.value : apply(state, { type: 'pickup', seat: state.turn });
      expect(allCards(next).length + next.burnedCount).toBe(52);
      expect(next.version).toBe(state.version + 1);
      state = deepFreeze(next);
    }
  });
});
