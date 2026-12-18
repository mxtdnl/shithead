// Table copy (DESIGN_STYLE.md §13).

import { rankOf, type Card, type LastAction, type SeatId } from '../../engine';
import type { SeatMeta } from '../../drivers';
import { RANK_WORDS } from '../../ui';

type Names = Partial<Record<SeatId, string>>;

const nameOf = (names: Names, seat: SeatId) => names[seat] ?? 'Someone';

/** "a 9", "an 8", "an Ace". */
export function aCard(card: Card): string {
  const word = RANK_WORDS[rankOf(card)];
  return `${/^(8|A)/.test(word) ? 'an' : 'a'} ${word}`;
}

/** "Your round" or "Sam's round". */
export function roundLine(turn: SeatId, viewer: SeatId, names: Names): string {
  return turn === viewer ? 'Your round' : `${nameOf(names, turn)}'s round`;
}

export const REARRANGE_LINE = 'Set out your table cards';
export const MUST_PICK_UP = 'Nothing to play — pick up the pile';

/** The toast for what just happened, if it deserves one. */
export function toastFor(
  last: LastAction | null,
  names: Names,
): { message: string; tone: 'info' | 'error' } | null {
  if (!last) return null;
  if (last.type === 'play' && last.burned === 'ten')
    return { message: 'Into the fire!', tone: 'info' };
  if (last.type === 'play' && last.burned === 'quartet') {
    return { message: 'Four of a kind — into the fire!', tone: 'info' };
  }
  if (last.type === 'failedDown') {
    return {
      message: `${nameOf(names, last.seat)} turned ${aCard(last.card)}. Pick up!`,
      tone: 'error',
    };
  }
  return null;
}

export const LEAVE_TITLE = 'Leave the table?';
export const LEAVE_BODY = 'The landlord will play out your cards for the rest of this game.';

/** "{Name} stepped outside", "The landlord's playing for {Name}", "{Name}'s back at the table". */
export function seatToasts(
  before: Readonly<Partial<Record<SeatId, SeatMeta>>>,
  after: Readonly<Partial<Record<SeatId, SeatMeta>>>,
  order: readonly SeatId[],
): string[] {
  const lines: string[] = [];
  for (const seat of order) {
    const was = before[seat];
    const now = after[seat];
    if (!was || !now || now.kind !== 'human') continue;
    if (was.controller === 'self' && now.controller === 'bot') {
      lines.push(`The landlord's playing for ${now.name}`);
    } else if (was.controller === 'bot' && now.controller === 'self') {
      lines.push(`${now.name}'s back at the table`);
    } else if (
      now.controller === 'self' &&
      was.presence === 'online' &&
      now.presence === 'offline'
    ) {
      lines.push(`${now.name} stepped outside`);
    }
  }
  return lines;
}
