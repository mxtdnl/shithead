import { expect, test } from '@playwright/test';
import { describeAction, pileRequirement, type SeatId } from '../../src/engine';
import { pileStatusText } from '../../src/ui/PileStatus/pileStatusText';
import { chooseMove } from '../table/strategy';
import {
  announcement,
  openTable,
  readyAllDirect,
  snapshot,
  submitDirect,
  waitForVersion,
} from '../table/table';

/*
 * The polite live region (DESIGN_STYLE.md §14): after every move it says what happened,
 * then whose round it is: "Sam played two nines. Your round. Beat 9.", "Alex picked up
 * 7 cards. Sam's round.", "Sam played a ten — into the fire! Your round. Anything goes."
 */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const withStop = (p: string) => (/[.!?]$/.test(p) ? p : `${p}.`);

test('every move is announced, followed by whose round it is', async ({ page }) => {
  test.setTimeout(180_000);
  await openTable(page, { players: 3 });
  await readyAllDirect(page);
  const seen = new Set<string>();

  for (let i = 0; i < 600; i++) {
    const before = await snapshot(page);
    if (before.state.phase === 'finished') break;
    await submitDirect(page, chooseMove(before.state));
    await waitForVersion(page, before.state.version);
    const { state, seats } = await snapshot(page);
    const names: Partial<Record<SeatId, string>> = {};
    for (const s of state.order) names[s] = seats[s]?.name ?? s;
    const last = state.last;
    if (!last) throw new Error('No last action');

    // The dev table hands the viewer to whoever's turn it is just after the move, so the
    // round line is either "Your round. <pile rule>." or "<Name>'s round.".
    const said = withStop(describeAction(last, names, state.winner));
    const expected =
      state.phase === 'play'
        ? [
            `${said} Your round. ${pileStatusText(pileRequirement(state.pile))}.`,
            `${said} ${names[state.turn]}'s round.`,
          ]
        : [said];
    await expect
      .poll(() => announcement(page).textContent(), { message: expected.join(' | ') })
      .toMatch(new RegExp(`^(${expected.map(escape).join('|')})$`));

    const kind =
      last.type === 'play'
        ? last.burned
          ? `burn-${last.burned}`
          : last.cards.length > 1
            ? 'play-set'
            : 'play'
        : last.type;
    seen.add(state.phase === 'finished' ? 'win' : kind);
  }

  // The §14 examples, and the endings, all came up.
  for (const kind of ['play', 'play-set', 'pickup', 'burn-ten', 'win']) {
    expect([...seen], `no "${kind}" announcement`).toContain(kind);
  }
  await expect(announcement(page)).toHaveText(/ wins!$/);
});

test('the §14 phrasing: sets, burns, pickups and your round', () => {
  const names = { s0: 'Sam', s1: 'Alex' } as const;
  expect(
    describeAction(
      { type: 'play', seat: 's0', cards: ['9H', '9S'], source: 'hand', burned: null, drew: 0 },
      names,
    ),
  ).toBe('Sam played two nines');
  expect(
    describeAction(
      { type: 'play', seat: 's0', cards: ['TH'], source: 'hand', burned: 'ten', drew: 0 },
      names,
    ),
  ).toMatch(/into the fire!$/);
  expect(describeAction({ type: 'pickup', seat: 's1', pickedUp: 7 }, names)).toBe(
    'Alex picked up 7 cards',
  );
  expect(pileStatusText(pileRequirement(['9C']))).toBe('Beat 9');
});

test('R reads the pile status aloud', async ({ page }) => {
  await openTable(page, { players: 2 });
  await readyAllDirect(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('r');
  const { state } = await snapshot(page);
  await expect(announcement(page)).toHaveText(pileStatusText(pileRequirement(state.pile)));
});
