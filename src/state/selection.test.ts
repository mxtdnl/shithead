import { describe, expect, it } from 'vitest';
import { legalMoves } from '../engine';
import { player, playState } from '../engine/testUtils';
import {
  isLegalSelection,
  playableCards,
  selectionSummary,
  toggleCard,
  useSelection,
} from './selection';

const hand = ['9H', '9S', '9C', 'KD', '4C'] as const;

describe('toggleCard', () => {
  it('selects a card of the source', () => {
    expect(toggleCard([], '9H', hand)).toEqual(['9H']);
  });

  it('adds cards of the same rank', () => {
    expect(toggleCard(['9H'], '9S', hand)).toEqual(['9H', '9S']);
    expect(toggleCard(['9H', '9S'], '9C', hand)).toEqual(['9H', '9S', '9C']);
  });

  it('replaces the selection when another rank is chosen', () => {
    expect(toggleCard(['9H', '9S'], 'KD', hand)).toEqual(['KD']);
  });

  it('deselects a selected card', () => {
    expect(toggleCard(['9H', '9S'], '9H', hand)).toEqual(['9S']);
    expect(toggleCard(['9H'], '9H', hand)).toEqual([]);
  });

  it('ignores cards outside the current source', () => {
    expect(toggleCard(['9H'], '9D', hand)).toEqual(['9H']);
    expect(toggleCard([], 'AS', hand)).toEqual([]);
  });

  it('never mutates its input', () => {
    const selected = Object.freeze(['9H'] as const);
    expect(() => toggleCard(selected, '9S', hand)).not.toThrow();
    expect(selected).toEqual(['9H']);
  });
});

describe('legality helpers', () => {
  const state = playState({
    pile: ['8D'],
    players: { s0: player(['9H', '9S', '4C', 'TD']) },
  });
  const moves = legalMoves(state, 's0');

  it('accepts exactly the legal plays', () => {
    expect(isLegalSelection(['9H'], moves)).toBe(true);
    expect(isLegalSelection(['9S', '9H'], moves)).toBe(true);
    expect(isLegalSelection(['TD'], moves)).toBe(true);
    expect(isLegalSelection(['4C'], moves)).toBe(false);
    expect(isLegalSelection([], moves)).toBe(false);
  });

  it('marks cards that appear in a legal play', () => {
    expect([...playableCards(moves)].sort()).toEqual(['9H', '9S', 'TD']);
  });

  it('summarises a selection for the action bar', () => {
    expect(selectionSummary([])).toBeNull();
    expect(selectionSummary(['9H', '9S'])).toEqual({ rank: '9', count: 2 });
  });
});

describe('useSelection', () => {
  it('toggles and clears', () => {
    const { toggle, clear } = useSelection.getState();
    clear();
    toggle('9H', hand);
    toggle('9S', hand);
    expect(useSelection.getState().cards).toEqual(['9H', '9S']);
    toggle('KD', hand);
    expect(useSelection.getState().cards).toEqual(['KD']);
    clear();
    expect(useSelection.getState().cards).toEqual([]);
  });
});
