import { describe, expect, it } from 'vitest';
import {
  cardName,
  formatCards,
  fullDeck,
  isCard,
  isSeatId,
  isSpecial,
  parseCard,
  parseCards,
  rankName,
  rankOf,
  RANKS,
  rankValue,
  suitOf,
} from './cards';

describe('cards', () => {
  it('ranks run 2 low to ace high with values 2–14', () => {
    expect(RANKS.map(rankValue)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(rankValue('T')).toBe(10);
    expect(rankValue('J')).toBe(11);
    expect(rankValue('Q')).toBe(12);
    expect(rankValue('K')).toBe(13);
    expect(rankValue('A')).toBe(14);
  });

  it('a full deck has 52 distinct valid cards', () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck).size).toBe(52);
    expect(deck.every(isCard)).toBe(true);
  });

  it.each([
    ['2', true],
    ['3', true],
    ['T', true],
    ['7', false],
    ['A', false],
    ['4', false],
  ] as const)('isSpecial(%s) is %s', (rank, expected) => {
    expect(isSpecial(rank)).toBe(expected);
  });

  it('reads rank and suit from a card', () => {
    expect(rankOf('TH')).toBe('T');
    expect(suitOf('TH')).toBe('H');
  });

  it.each(['AS', '7C', 'TH', '2D'])('parses %s', (code) => {
    expect(parseCard(code)).toBe(code);
  });

  it.each(['', 'A', '1S', 'AX', 'ASX', '10H', 'as'])('rejects %j as a card', (code) => {
    expect(parseCard(code)).toBeNull();
  });

  it('parses and formats concatenated card strings', () => {
    expect(parseCards('AS7C2D')).toEqual(['AS', '7C', '2D']);
    expect(parseCards('')).toEqual([]);
    expect(parseCards('AS7')).toBeNull();
    expect(parseCards('ASXX')).toBeNull();
    expect(formatCards(['AS', '7C', '2D'])).toBe('AS7C2D');
    expect(formatCards([])).toBe('');
  });

  it.each([
    ['9H', 'Nine of hearts'],
    ['TS', 'Ten of spades'],
    ['AC', 'Ace of clubs'],
    ['QD', 'Queen of diamonds'],
    ['2H', 'Two of hearts'],
  ] as const)('names %s as "%s"', (card, name) => {
    expect(cardName(card)).toBe(name);
  });

  it('names ranks', () => {
    expect(RANKS.map(rankName)).toEqual([
      'Two',
      'Three',
      'Four',
      'Five',
      'Six',
      'Seven',
      'Eight',
      'Nine',
      'Ten',
      'Jack',
      'Queen',
      'King',
      'Ace',
    ]);
  });

  it('recognises seat ids', () => {
    expect(['s0', 's4'].every(isSeatId)).toBe(true);
    expect(['s5', 'x', 3].some(isSeatId)).toBe(false);
  });
});
