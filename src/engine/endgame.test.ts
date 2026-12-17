import { describe, expect, it } from 'vitest';
import type { Card, SeatId } from './cards';
import { applyMove, cardCounts, chooseFirstSeat, currentSource, shitheads } from './game';
import { createRng, type Rng } from './rng';
import { deepFreeze, player, playState } from './testUtils';
import type { GameState, Move, RuleErrorCode } from './types';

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

const NO_DOWN: (Card | null)[] = [null, null, null];

describe('card sources', () => {
  it('plays from the hand while it holds any cards', () => {
    expect(currentSource(playState({}), 's0')).toBe('hand');
  });

  it('plays from the upcards once the hand and stock are empty', () => {
    const state = playState({ players: { s0: player([], ['8C'], ['QC', null, null]) } });
    expect(currentSource(state, 's0')).toBe('up');
  });

  it('plays from the downcards once the hand and upcards are empty', () => {
    const state = playState({ players: { s0: player([], [], [null, 'QC', null]) } });
    expect(currentSource(state, 's0')).toBe('down');
  });

  it('has no source when the player has no cards', () => {
    const state = playState({ players: { s0: player([], [], NO_DOWN) } });
    expect(currentSource(state, 's0')).toBe('none');
  });

  it('treats an empty hand while the stock has cards as a broken game', () => {
    const state = playState({ stock: ['2C'], players: { s0: player([], ['8C']) } });
    expect(() => currentSource(state, 's0')).toThrow(/Broken state/);
  });
});

describe('upcards', () => {
  const upPhase = (up: Card[], pile: Card[] = [], down: (Card | null)[] = ['QC', 'KC', 'AC']) =>
    playState({ pile, players: { s0: player([], up, down) } });

  it('plays a single upcard', () => {
    const next = apply(upPhase(['8C', 'JD']), { type: 'play', seat: 's0', cards: ['8C'] });
    expect(next.players.s0.up).toEqual(['JD']);
    expect(next.pile).toEqual(['8C']);
    expect(next.turn).toBe('s1');
    expect(next.last).toEqual({
      type: 'play',
      seat: 's0',
      cards: ['8C'],
      source: 'up',
      burned: null,
      drew: 0,
    });
  });

  it('plays a set of upcards of the same rank together', () => {
    const next = apply(upPhase(['8C', '8D', 'JD'], ['6H']), {
      type: 'play',
      seat: 's0',
      cards: ['8C', '8D'],
    });
    expect(next.players.s0.up).toEqual(['JD']);
    expect(next.pile).toEqual(['6H', '8C', '8D']);
  });

  it('upcards complete a quartet and burn; the player goes again from their upcards', () => {
    const next = apply(upPhase(['9C', '9D', '4S'], ['9H', '9S']), {
      type: 'play',
      seat: 's0',
      cards: ['9C', '9D'],
    });
    expect(next.pile).toEqual([]);
    expect(next.burnedCount).toBe(4);
    expect(next.turn).toBe('s0');
    expect(currentSource(next, 's0')).toBe('up');
  });

  it.each<[string, GameState, Move, RuleErrorCode]>([
    [
      'upcards while hand cards remain',
      playState({ players: { s0: player(['4C'], ['8C']) } }),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'WRONG_SOURCE',
    ],
    [
      'a last hand card combined with a matching upcard',
      playState({ players: { s0: player(['8D'], ['8C', 'JD']) } }),
      { type: 'play', seat: 's0', cards: ['8D', '8C'] },
      'WRONG_SOURCE',
    ],
    [
      'a downcard played as if it were an upcard',
      playState({ players: { s0: player([], ['4D'], ['8C', null, null]) } }),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'WRONG_SOURCE',
    ],
    [
      'a card that is not an upcard',
      playState({ players: { s0: player([], ['8C']) } }),
      { type: 'play', seat: 's0', cards: ['8D'] },
      'CARD_NOT_IN_SOURCE',
    ],
    [
      'an upcard too low for the pile',
      playState({ pile: ['KH'], players: { s0: player([], ['8C']) } }),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'ILLEGAL_RANK',
    ],
    [
      'a hand play once only downcards are left',
      playState({ players: { s0: player([], [], ['8C', null, null]) } }),
      { type: 'play', seat: 's0', cards: ['8C'] },
      'WRONG_SOURCE',
    ],
  ])('rejects %s', (_label, state, move, code) => {
    expectError(state, move, code);
  });

  it('after picking up in the upcard phase, the hand must be played first', () => {
    let state = playState({
      pile: ['9H'],
      players: { s0: player([], ['4C', 'KD'], ['QC', 'KC', 'AC']), s1: player(['5S', 'JS', 'QS']) },
    });
    state = apply(state, { type: 'pickup', seat: 's0' });
    expect(state.players.s0.hand).toEqual(['9H']);
    state = apply(state, { type: 'play', seat: 's1', cards: ['5S'] });
    expect(currentSource(state, 's0')).toBe('hand');
    expectError(state, { type: 'play', seat: 's0', cards: ['KD'] }, 'WRONG_SOURCE');
    state = apply(state, { type: 'play', seat: 's0', cards: ['9H'] });
    state = apply(state, { type: 'play', seat: 's1', cards: ['JS'] });
    expect(currentSource(state, 's0')).toBe('up');
    expect(apply(state, { type: 'play', seat: 's0', cards: ['KD'] }).players.s0.up).toEqual(['4C']);
  });
});

describe('downcards', () => {
  it('a legal downcard is turned and resolves like any play', () => {
    const state = playState({ pile: ['6H'], players: { s0: player([], [], ['QC', '5D', 'KC']) } });
    const next = apply(state, { type: 'playDown', seat: 's0', slot: 0 });
    expect(next.players.s0.down).toEqual([null, '5D', 'KC']);
    expect(next.pile).toEqual(['6H', 'QC']);
    expect(next.turn).toBe('s1');
    expect(next.last).toEqual({
      type: 'play',
      seat: 's0',
      cards: ['QC'],
      source: 'down',
      burned: null,
      drew: 0,
    });
  });

  it('a downcard 10 burns and the player turns another downcard', () => {
    let state = playState({
      pile: ['KH', 'AH'],
      players: { s0: player([], [], ['TC', '5D', '6D']) },
    });
    state = apply(state, { type: 'playDown', seat: 's0', slot: 0 });
    expect(state.pile).toEqual([]);
    expect(state.burnedCount).toBe(3);
    expect(state.turn).toBe('s0');
    expect(state.last).toMatchObject({ type: 'play', source: 'down', burned: 'ten' });
    expectError(state, { type: 'play', seat: 's0', cards: ['5D'] }, 'WRONG_SOURCE');
    expectError(state, { type: 'playDown', seat: 's0', slot: 0 }, 'SLOT_EMPTY');
    state = apply(state, { type: 'playDown', seat: 's0', slot: 1 });
    expect(state.pile).toEqual(['5D']);
    expect(state.turn).toBe('s1');
  });

  it('an illegal downcard joins the pile, the player picks it all up and the turn ends', () => {
    const state = playState({
      pile: ['9H', 'KD'],
      players: { s0: player([], [], ['4C', '5D', null]) },
    });
    const next = apply(state, { type: 'playDown', seat: 's0', slot: 0 });
    expect(next.players.s0.hand).toEqual(['9H', 'KD', '4C']);
    expect(next.players.s0.down).toEqual([null, '5D', null]);
    expect(next.pile).toEqual([]);
    expect(next.turn).toBe('s1');
    expect(next.version).toBe(state.version + 1);
    expect(next.phase).toBe('play');
    expect(next.last).toEqual({ type: 'failedDown', seat: 's0', card: '4C', pickedUp: 3 });
  });

  it('after a failed downcard, the hand must be emptied before the next downcard', () => {
    let state = playState({
      pile: ['KD'],
      players: { s0: player([], [], ['4C', '5D', null]), s1: player(['6S', '7S', '8S']) },
    });
    state = apply(state, { type: 'playDown', seat: 's0', slot: 0 });
    state = apply(state, { type: 'play', seat: 's1', cards: ['6S'] });
    expect(currentSource(state, 's0')).toBe('hand');
    expectError(state, { type: 'playDown', seat: 's0', slot: 1 }, 'WRONG_SOURCE');
    state = apply(state, { type: 'play', seat: 's0', cards: ['KD'] });
    state = apply(state, { type: 'pickup', seat: 's1' });
    expectError(state, { type: 'playDown', seat: 's0', slot: 1 }, 'WRONG_SOURCE');
    state = apply(state, { type: 'play', seat: 's0', cards: ['4C'] });
    state = apply(state, { type: 'play', seat: 's1', cards: ['7S'] });
    expect(currentSource(state, 's0')).toBe('down');
    state = apply(state, { type: 'playDown', seat: 's0', slot: 1 });
    expect(state.pile).toEqual(['4C', '7S', '5D']);
  });

  it.each<[string, GameState, Move, RuleErrorCode]>([
    [
      'a downcard while upcards remain',
      playState({ players: { s0: player([], ['4D'], ['8C', null, null]) } }),
      { type: 'playDown', seat: 's0', slot: 0 },
      'WRONG_SOURCE',
    ],
    [
      'an empty slot',
      playState({ players: { s0: player([], [], ['8C', null, null]) } }),
      { type: 'playDown', seat: 's0', slot: 1 },
      'SLOT_EMPTY',
    ],
    [
      'a slot that does not exist',
      playState({ players: { s0: player([], [], ['8C', null, null]) } }),
      { type: 'playDown', seat: 's0', slot: 3 as 0 },
      'SLOT_EMPTY',
    ],
    [
      'a downcard out of turn',
      playState({ players: { s1: player([], [], ['8C', null, null]) } }),
      { type: 'playDown', seat: 's1', slot: 0 },
      'NOT_YOUR_TURN',
    ],
  ])('rejects %s', (_label, state, move, code) => {
    expectError(state, move, code);
  });
});

describe('winning', () => {
  function expectWon(next: GameState, seat: SeatId): void {
    expect(next.phase).toBe('finished');
    expect(next.winner).toBe(seat);
    for (const move of [
      { type: 'play', seat: 's1', cards: ['4C'] },
      { type: 'pickup', seat: 's1' },
      { type: 'playDown', seat: 's1', slot: 0 },
      { type: 'swap', seat: 's1', handCard: '4C', upCard: '8C' },
      { type: 'ready', seat: 's1' },
    ] satisfies Move[]) {
      expectError(next, move, 'WRONG_PHASE');
    }
  }

  it('wins by playing the last hand card', () => {
    const state = playState({ pile: ['3S'], players: { s0: player(['9C'], [], NO_DOWN) } });
    expectWon(apply(state, { type: 'play', seat: 's0', cards: ['9C'] }), 's0');
  });

  it('wins by playing the last upcards', () => {
    const state = playState({ players: { s0: player([], ['9C', '9D'], NO_DOWN) } });
    expectWon(apply(state, { type: 'play', seat: 's0', cards: ['9C', '9D'] }), 's0');
  });

  it('wins by turning a legal final downcard', () => {
    const state = playState({ pile: ['4H'], players: { s0: player([], [], [null, '9C', null]) } });
    expectWon(apply(state, { type: 'playDown', seat: 's0', slot: 1 }), 's0');
  });

  it('wins with a final downcard 10 rather than playing again', () => {
    const state = playState({ pile: ['AS'], players: { s0: player([], [], [null, null, 'TC']) } });
    const next = apply(state, { type: 'playDown', seat: 's0', slot: 2 });
    expectWon(next, 's0');
    expect(next.burnedCount).toBe(2);
    expect(next.pile).toEqual([]);
  });

  it('wins with a final hand 10', () => {
    const state = playState({ pile: ['AS'], players: { s0: player(['TD'], [], NO_DOWN) } });
    expectWon(apply(state, { type: 'play', seat: 's0', cards: ['TD'] }), 's0');
  });

  it('an illegal final downcard does not win', () => {
    const state = playState({ pile: ['AS'], players: { s0: player([], [], [null, null, '4C']) } });
    const next = apply(state, { type: 'playDown', seat: 's0', slot: 2 });
    expect(next.phase).toBe('play');
    expect(next.winner).toBeNull();
    expect(next.players.s0.hand).toEqual(['AS', '4C']);
  });
});

describe('card counts and the Shithead', () => {
  const finished = (players: Parameters<typeof playState>[0]['players'], order?: SeatId[]) =>
    deepFreeze({
      ...playState({ order, players }),
      phase: 'finished' as const,
      winner: 's0' as const,
    });

  it('counts hand, upcards and remaining downcards', () => {
    const state = playState({
      order: ['s0', 's1', 's2'],
      players: {
        s0: player([], [], NO_DOWN),
        s1: player(['4C', '5C'], ['6C'], ['7C', null, '8C']),
        s2: player(['9C', 'JC', 'QC', 'KC', 'AC'], [], NO_DOWN),
      },
    });
    expect(cardCounts(state)).toEqual({ s0: 0, s1: 5, s2: 5 });
  });

  it('the player with the most cards is the Shithead', () => {
    const state = finished(
      {
        s0: player([], [], NO_DOWN),
        s1: player(['4C'], [], NO_DOWN),
        s2: player(['5C', '6C'], [], NO_DOWN),
      },
      ['s0', 's1', 's2'],
    );
    expect(shitheads(state)).toEqual(['s2']);
  });

  it('every tied player is a Shithead, in turn order', () => {
    const state = finished(
      {
        s0: player([], [], NO_DOWN),
        s3: player(['4C', '5C'], [], NO_DOWN),
        s1: player(['6C'], ['7C'], NO_DOWN),
        s4: player(['8C'], [], NO_DOWN),
      },
      ['s0', 's3', 's1', 's4'],
    );
    expect(shitheads(state)).toEqual(['s3', 's1']);
  });

  it('there is no Shithead until the game is finished', () => {
    expect(shitheads(playState({}))).toEqual([]);
  });
});

describe('who goes first', () => {
  const order: SeatId[] = ['s0', 's1', 's2', 's3'];
  const fixed = (value: number): Rng => ({ next: () => value });

  it('the first game in a room starts with a random seat', () => {
    expect(chooseFirstSeat({ order, previousShitheads: null, rng: fixed(0) })).toBe('s0');
    expect(chooseFirstSeat({ order, previousShitheads: null, rng: fixed(0.99) })).toBe('s3');
    const seen = new Set<SeatId>();
    const rng = createRng(5);
    for (let i = 0; i < 200; i++)
      seen.add(chooseFirstSeat({ order, previousShitheads: null, rng }));
    expect([...seen].sort()).toEqual(order);
  });

  it('a single Shithead leads the next game', () => {
    for (const value of [0, 0.5, 0.99]) {
      expect(chooseFirstSeat({ order, previousShitheads: ['s2'], rng: fixed(value) })).toBe('s2');
    }
  });

  it('tied Shitheads are chosen between at random', () => {
    const previousShitheads: SeatId[] = ['s1', 's3'];
    expect(chooseFirstSeat({ order, previousShitheads, rng: fixed(0) })).toBe('s1');
    expect(chooseFirstSeat({ order, previousShitheads, rng: fixed(0.99) })).toBe('s3');
  });

  it('Shitheads who have left are ignored', () => {
    expect(chooseFirstSeat({ order, previousShitheads: ['s4', 's1'], rng: fixed(0.99) })).toBe(
      's1',
    );
  });

  it('a random seat goes first if no Shithead is still at the table', () => {
    expect(chooseFirstSeat({ order, previousShitheads: ['s4'], rng: fixed(0.99) })).toBe('s3');
    expect(chooseFirstSeat({ order, previousShitheads: [], rng: fixed(0.3) })).toBe('s1');
  });

  it('needs at least one seat', () => {
    expect(() => chooseFirstSeat({ order: [], previousShitheads: null, rng: fixed(0) })).toThrow();
  });
});
