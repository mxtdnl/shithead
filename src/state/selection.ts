// Which of the viewer's cards are chosen to play (optimistic, local only).

import { create } from 'zustand';
import { rankOf, type Card, type Move, type Rank } from '../engine';

export type SelectableSource = 'hand' | 'up';

/**
 * The next selection after the viewer taps `card`. A selection only ever holds
 * cards of one rank from the current source: a card outside it is ignored,
 * tapping a selected card deselects it, a card of the same rank joins, and a
 * card of another rank replaces the selection.
 */
export function toggleCard(
  selected: readonly Card[],
  card: Card,
  sourceCards: readonly Card[],
): Card[] {
  if (!sourceCards.includes(card)) return [...selected];
  if (selected.includes(card)) return selected.filter((c) => c !== card);
  const first = selected[0];
  if (first !== undefined && rankOf(first) === rankOf(card)) return [...selected, card];
  return [card];
}

function sameCards(a: readonly Card[], b: readonly Card[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((c, i) => c === y[i]);
}

/** True when `selected` is exactly one of the legal plays. */
export function isLegalSelection(selected: readonly Card[], moves: readonly Move[]): boolean {
  if (selected.length === 0) return false;
  return moves.some((m) => m.type === 'play' && sameCards(m.cards, selected));
}

/** Cards that appear in at least one legal play. */
export function playableCards(moves: readonly Move[]): Set<Card> {
  const out = new Set<Card>();
  for (const m of moves) if (m.type === 'play') for (const c of m.cards) out.add(c);
  return out;
}

/** Rank and count for the action bar's "Play 2 × 9", or null. */
export function selectionSummary(selected: readonly Card[]): { rank: Rank; count: number } | null {
  const first = selected[0];
  return first === undefined ? null : { rank: rankOf(first), count: selected.length };
}

interface SelectionStore {
  cards: Card[];
  /** Tap a card of the current source (see toggleCard). */
  toggle: (card: Card, sourceCards: readonly Card[]) => void;
  clear: () => void;
}

export const useSelection = create<SelectionStore>((set) => ({
  cards: [],
  toggle: (card, sourceCards) => set((s) => ({ cards: toggleCard(s.cards, card, sourceCards) })),
  clear: () => set((s) => (s.cards.length === 0 ? s : { cards: [] })),
}));
