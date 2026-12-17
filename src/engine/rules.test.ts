import { describe, expect, it } from 'vitest';
import { RANKS, type Card, type Rank } from './cards';
import { effectiveTop, isLegalRank, isQuartetOnTop, pileRequirement } from './rules';

/** Each row: a pile (bottom → top) and the ranks legal on it, as a string. */
const MATRIX: [string, Card[], string][] = [
  ['an empty pile', [], '23456789TJQKA'],
  ['a 2', ['2H'], '23456789TJQKA'],
  ['a 4', ['4H'], '23456789TJQKA'],
  ['a 5', ['5H'], '2356789TJQKA'],
  ['a 6', ['6H'], '236789TJQKA'],
  ['a 7', ['7H'], '234567T'],
  ['an 8', ['8H'], '2389TJQKA'],
  ['a 9', ['9H'], '239TJQKA'],
  ['a 10', ['TH'], '23TJQKA'],
  ['a jack', ['JH'], '23TJQKA'],
  ['a queen', ['QH'], '23TQKA'],
  ['a king', ['KH'], '23TKA'],
  ['an ace', ['AH'], '23TA'],
  ['a 3 alone', ['3H'], '23456789TJQKA'],
  ['3s only', ['3H', '3S'], '23456789TJQKA'],
  ['3s over a 9', ['9H', '3S', '3C'], '239TJQKA'],
  ['a 3 over a 7', ['7H', '3S'], '234567T'],
  ['a 3 over a 2', ['KS', '2H', '3S'], '23456789TJQKA'],
  ['a king over a 7', ['7H', 'KS'], '23TKA'],
];

describe('a legal play', () => {
  describe.each(MATRIX)('on %s', (_label, pile, legal) => {
    it.each(RANKS.map((r) => [r, legal.includes(r)] as [Rank, boolean]))(
      '%s is legal: %s',
      (rank, expected) => {
        expect(isLegalRank(rank, pile)).toBe(expected);
      },
    );
  });

  it('7 on 7 is legal; 8 on 7 is illegal; 10, 2 and 3 on 7 are legal', () => {
    expect(isLegalRank('7', ['7C'])).toBe(true);
    expect(isLegalRank('8', ['7C'])).toBe(false);
    expect(isLegalRank('T', ['7C'])).toBe(true);
    expect(isLegalRank('2', ['7C'])).toBe(true);
    expect(isLegalRank('3', ['7C'])).toBe(true);
  });

  it('the 7 rule survives a 3 played on top of it', () => {
    expect(isLegalRank('8', ['7C', '3D'])).toBe(false);
    expect(isLegalRank('6', ['7C', '3D'])).toBe(true);
    expect(isLegalRank('7', ['7C', '3D', '3H'])).toBe(true);
  });
});

describe('the effective top card', () => {
  it.each<[string, Card[], Card | null]>([
    ['empty pile', [], null],
    ['only 3s', ['3C', '3D'], null],
    ['plain top', ['4C', '9H'], '9H'],
    ['3s over a 9', ['4C', '9H', '3C', '3D'], '9H'],
    ['3 over a 2', ['2S', '3D'], '2S'],
  ])('%s', (_label, pile, expected) => {
    expect(effectiveTop(pile)).toBe(expected);
  });
});

describe('pileRequirement', () => {
  it.each<[string, Card[], ReturnType<typeof pileRequirement>]>([
    ['empty pile', [], { kind: 'any', hiddenByThree: false }],
    ['only 3s', ['3C'], { kind: 'any', hiddenByThree: true }],
    ['a 2', ['2C'], { kind: 'any', rank: '2', hiddenByThree: false }],
    ['a 7', ['7C'], { kind: 'sevenOrLower', rank: '7', hiddenByThree: false }],
    ['a 3 over a 7', ['7C', '3H'], { kind: 'sevenOrLower', rank: '7', hiddenByThree: true }],
    ['a 9', ['9C'], { kind: 'beat', rank: '9', hiddenByThree: false }],
    ['3s over a 9', ['9C', '3H', '3D'], { kind: 'beat', rank: '9', hiddenByThree: true }],
    ['a 9 over a 3', ['3H', '9C'], { kind: 'beat', rank: '9', hiddenByThree: false }],
  ])('%s', (_label, pile, expected) => {
    expect(pileRequirement(pile)).toEqual(expected);
  });
});

describe('quartet on top', () => {
  it.each<[string, Card[], boolean]>([
    ['empty pile', [], false],
    ['three of a kind', ['8C', '8D', '8H'], false],
    ['four 8s', ['8C', '8D', '8H', '8S'], true],
    ['four 8s over other cards', ['4C', 'KD', '8C', '8D', '8H', '8S'], true],
    ['8, 8, 3, 8, 8: a 3 breaks the run', ['8C', '8D', '3C', '8H', '8S'], false],
    ['four 3s', ['3C', '3D', '3H', '3S'], true],
    ['four 2s', ['2C', '2D', '2H', '2S'], true],
    ['four 7s', ['7C', '7D', '7H', '7S'], true],
    ['three 3s over a 3-free run', ['9C', '3D', '3H', '3S'], false],
    ['quartet not on top', ['8C', '8D', '8H', '8S', '9C'], false],
  ])('%s → %s', (_label, pile, expected) => {
    expect(isQuartetOnTop(pile)).toBe(expected);
  });
});
