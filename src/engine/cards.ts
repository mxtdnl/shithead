// Card model and encoding (BUILD_PLAN.md §3.2).

export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';
export type Suit = 'C' | 'D' | 'H' | 'S';
export type Card = `${Rank}${Suit}`;
export type SeatId = 's0' | 's1' | 's2' | 's3' | 's4';

/** Ranks from low to high. Aces are high. */
export const RANKS: readonly Rank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'T',
  'J',
  'Q',
  'K',
  'A',
];
export const SUITS: readonly Suit[] = ['C', 'D', 'H', 'S'];
export const SEAT_IDS: readonly SeatId[] = ['s0', 's1', 's2', 's3', 's4'];

const RANK_VALUES: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const RANK_NAMES: Readonly<Record<Rank, string>> = {
  '2': 'Two',
  '3': 'Three',
  '4': 'Four',
  '5': 'Five',
  '6': 'Six',
  '7': 'Seven',
  '8': 'Eight',
  '9': 'Nine',
  T: 'Ten',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
  A: 'Ace',
};

const SUIT_NAMES: Readonly<Record<Suit, string>> = {
  C: 'clubs',
  D: 'diamonds',
  H: 'hearts',
  S: 'spades',
};

export function rankValue(rank: Rank): number {
  return RANK_VALUES[rank];
}

export function rankOf(card: Card): Rank {
  return card[0] as Rank;
}

export function suitOf(card: Card): Suit {
  return card[1] as Suit;
}

/** 2, 3 and 10 are playable on anything. (7 has a power but is not "always legal".) */
export function isSpecial(rank: Rank): boolean {
  return rank === '2' || rank === '3' || rank === 'T';
}

export function isRank(value: unknown): value is Rank {
  return typeof value === 'string' && (RANKS as readonly string[]).includes(value);
}

export function isSuit(value: unknown): value is Suit {
  return typeof value === 'string' && (SUITS as readonly string[]).includes(value);
}

export function isCard(value: unknown): value is Card {
  return typeof value === 'string' && value.length === 2 && isRank(value[0]) && isSuit(value[1]);
}

export function isSeatId(value: unknown): value is SeatId {
  return typeof value === 'string' && (SEAT_IDS as readonly string[]).includes(value);
}

/** The 52 cards of one pack, in a fixed order (by suit, then rank). */
export function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(`${rank}${suit}`);
    }
  }
  return deck;
}

/** Parses one 2-character card code; null if it is not a valid card. */
export function parseCard(code: string): Card | null {
  return isCard(code) ? code : null;
}

/**
 * Parses a concatenated card string ("AS7C2D", "" when empty). Returns null if
 * the string has an odd length or contains an invalid card.
 */
export function parseCards(text: string): Card[] | null {
  if (text.length % 2 !== 0) return null;
  const cards: Card[] = [];
  for (let i = 0; i < text.length; i += 2) {
    const card = parseCard(text.slice(i, i + 2));
    if (card === null) return null;
    cards.push(card);
  }
  return cards;
}

/** Concatenates cards into the database string form. */
export function formatCards(cards: readonly Card[]): string {
  return cards.join('');
}

/** "Two", "Ten", "Ace". */
export function rankName(rank: Rank): string {
  return RANK_NAMES[rank];
}

/** "Nine of hearts", "Ten of spades": for screen readers and announcements. */
export function cardName(card: Card): string {
  return `${RANK_NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;
}
