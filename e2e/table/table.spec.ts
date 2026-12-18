import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { isLegalRank, rankOf, type Card } from '../../src/engine';
import { chooseMove, plays, quartetPlay, sourceOf } from './strategy';
import {
  advance,
  announcement,
  cardButton,
  nameOf,
  openTable,
  playThroughUi,
  readyAll,
  readyAllDirect,
  snapshot,
  viewerOnTurn,
  waitForVersion,
} from './table';

async function expectNoSeriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

test.describe('Dev table', () => {
  test('rearrange: swap by tapping and by dragging, then everyone is ready', async ({ page }) => {
    await openTable(page);
    await expect(page.getByText('Set out your table cards').first()).toBeVisible();
    const first = await snapshot(page);
    const { viewerSeat } = first;
    let { state } = first;
    const me = state.players[viewerSeat];
    const [h0, h1] = me.hand as [Card, Card];
    const [u0, u1] = me.up as [Card, Card];

    // Tap a hand card, then an upcard.
    await cardButton(page, h0).click();
    await expect(cardButton(page, h0)).toHaveAttribute('data-state', 'selected');
    await cardButton(page, u0).click();
    await waitForVersion(page, state.version);
    ({ state } = await snapshot(page));
    expect(state.players[viewerSeat].up).toContain(h0);
    expect(state.players[viewerSeat].hand).toContain(u0);

    // Drag a hand card onto an upcard.
    await cardButton(page, h1).dragTo(cardButton(page, u1));
    await waitForVersion(page, state.version);
    ({ state } = await snapshot(page));
    expect(state.players[viewerSeat].up).toContain(h1);

    // Ready, seat by seat (the dev table follows whoever is still choosing).
    await readyAll(page);
    ({ state } = await snapshot(page));
    expect(state.phase).toBe('play');
    await viewerOnTurn(page);
    await expect(page.getByText('Your round', { exact: true })).toBeVisible();
  });

  test('play a single card', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    await viewerOnTurn(page);
    const { state } = await snapshot(page);
    const single = plays(state).find((m) => m.cards.length === 1);
    if (!single) throw new Error('No single play');
    const card = single.cards[0] as Card;

    await cardButton(page, card).click();
    await expect(cardButton(page, card)).toHaveAttribute('data-state', 'selected');
    const play = page
      .getByRole('group', { name: 'Actions' })
      .getByRole('button', { name: /^Play/ });
    await expect(play).toBeEnabled();
    await play.click();
    await waitForVersion(page, state.version);
    await expect(
      page.getByRole('group', { name: new RegExp(`${nameOf(card)} on top`) }),
    ).toBeVisible();
    await expect(announcement(page)).toContainText('played a');
  });

  test('motion: plays and burns animate from state.last', async ({ page }) => {
    await openTable(page, { reducedMotion: false });
    await readyAllDirect(page);
    const state = await advance(page, (s) =>
      plays(s).some((m) => rankOf(m.cards[0] as Card) === 'T'),
    );
    const ten = plays(state).find((m) => rankOf(m.cards[0] as Card) === 'T');
    if (!ten) throw new Error('No ten');
    await playThroughUi(page, ten);
    // Cards fly into the fire as ghosts in the motion layer.
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().length))
      .toBeGreaterThan(0);
    await expect(page.getByText('Into the fire!', { exact: true })).toBeVisible();
  });

  test('play a set', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(page, (s) => plays(s).some((m) => m.cards.length >= 2));
    const set = plays(state).reduce((a, b) => (b.cards.length > a.cards.length ? b : a));
    await playThroughUi(page, set);
    const after = await snapshot(page);
    expect(after.state.last).toMatchObject({ type: 'play', cards: set.cards });
    await expect(announcement(page)).toContainText(/played (two|three|four) /);
  });

  test('burn with a 10 shows "Into the fire!"', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(page, (s) =>
      plays(s).some((m) => m.cards.length === 1 && rankOf(m.cards[0] as Card) === 'T'),
    );
    const ten = plays(state).find(
      (m) => m.cards.length === 1 && rankOf(m.cards[0] as Card) === 'T',
    );
    if (!ten) throw new Error('No ten');
    await playThroughUi(page, ten);
    await expect(page.getByText('Into the fire!', { exact: true })).toBeVisible();
    const after = await snapshot(page);
    expect(after.state.pile).toEqual([]);
    await expect(page.getByText(`${after.state.burnedCount} in the fire`)).toBeVisible();
  });

  test('quartet burn', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(page, (s) => quartetPlay(s) !== null);
    await playThroughUi(page, quartetPlay(state) as NonNullable<ReturnType<typeof quartetPlay>>);
    await expect(page.getByText('Four of a kind — into the fire!', { exact: true })).toBeVisible();
    expect((await snapshot(page)).state.last).toMatchObject({ burned: 'quartet' });
  });

  test('pick up the pile', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(page, (s) => s.pile.length >= 2);
    const handBefore = state.players[state.turn].hand.length;
    await playThroughUi(page, { type: 'pickup', seat: state.turn });
    const after = await snapshot(page);
    expect(after.state.players[state.turn].hand).toHaveLength(handBefore + state.pile.length);
    expect(after.state.pile).toEqual([]);
    await expect(announcement(page)).toContainText(`picked up ${state.pile.length} cards`);
  });

  test('play from the upcards', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(page, (s) => sourceOf(s) === 'up' && plays(s).length > 0);
    await viewerOnTurn(page);
    await expect(page.getByRole('group', { name: 'Your upcards' })).toBeVisible();
    // The empty hand has nothing to press; the upcards are the buttons now.
    await expect(page.getByRole('group', { name: 'Your hand' }).getByRole('button')).toHaveCount(0);
    await playThroughUi(page, chooseMove(state));
    expect((await snapshot(page)).state.last).toMatchObject({ type: 'play', source: 'up' });
  });

  test('a failed downcard picks up the pile', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    const state = await advance(
      page,
      (s) =>
        sourceOf(s) === 'down' &&
        s.players[s.turn].down.some((c) => c !== null && !isLegalRank(rankOf(c), s.pile)),
    );
    const seat = state.turn;
    const slot = state.players[seat].down.findIndex(
      (c) => c !== null && !isLegalRank(rankOf(c), state.pile),
    ) as 0 | 1 | 2;
    const card = state.players[seat].down[slot] as Card;
    await viewerOnTurn(page);
    await expect(
      page.getByRole('group', { name: 'Your downcards: choose one to turn over' }),
    ).toBeVisible();
    await playThroughUi(page, { type: 'playDown', seat, slot });
    const after = await snapshot(page);
    expect(after.state.last).toMatchObject({ type: 'failedDown', card });
    expect(after.state.players[seat].hand).toContain(card);
    await expect(page.getByText(/ turned an? .+\. Pick up!$/)).toBeVisible();
  });

  test('a full game through the UI ends with the WinnerSign', async ({ page }) => {
    test.setTimeout(180_000);
    await openTable(page);
    await readyAll(page);
    for (let i = 0; i < 300; i++) {
      const { state } = await snapshot(page);
      if (state.phase === 'finished') break;
      await playThroughUi(page, chooseMove(state));
    }
    const { state, seats } = await snapshot(page);
    expect(state.phase).toBe('finished');
    const winner = seats[state.winner as keyof typeof seats]?.name;
    const sign = page.getByRole('group', { name: 'Game over' });
    await expect(sign.getByRole('heading', { name: `${winner} wins!` })).toBeVisible();
    await expect(sign.getByText(/^Shithead: .+ \(\d+ cards?\)$/)).toBeVisible();
    await expect(announcement(page)).toContainText(`${winner} wins!`);
    await expect(sign.getByRole('button', { name: 'Rematch' })).toBeFocused();

    await sign.getByRole('button', { name: 'Rematch' }).click();
    await expect(page.getByText('Set out your table cards').first()).toBeVisible();
    expect((await snapshot(page)).state.phase).toBe('rearrange');
  });

  test('keyboard only: a full turn, and R reads the pile', async ({ page }) => {
    await openTable(page);
    await readyAllDirect(page);
    // Put a card on the pile so there is something to read and to pick up.
    let state = await advance(page, (s) => s.pile.length > 0 && plays(s).length > 0);
    await viewerOnTurn(page);

    // Tab lands on the hand first.
    await page.keyboard.press('Tab');
    const hand = page.getByRole('group', { name: 'Your hand' });
    await expect(hand.locator('button:focus')).toHaveCount(1);

    await page.keyboard.press('r');
    await expect(announcement(page)).toHaveText(/^(Beat |7 or lower|Anything goes)/);

    const keys = await hand
      .getByRole('button')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-motion-key')));
    const single = plays(state).find((m) => m.cards.length === 1);
    if (!single) throw new Error('No single play');
    const target = keys.indexOf(single.cards[0] as string);
    await page.keyboard.press('Home');
    for (let i = 0; i < target; i++) await page.keyboard.press('ArrowRight');
    await expect(cardButton(page, single.cards[0] as Card)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(cardButton(page, single.cards[0] as Card)).toHaveAttribute(
      'data-state',
      'selected',
    );
    await page.keyboard.press('Enter');
    await waitForVersion(page, state.version);
    const after = await snapshot(page);
    expect(after.state.last).toMatchObject({ type: 'play', seat: state.turn, cards: single.cards });
    expect(after.state.turn).not.toBe(state.turn);

    // Next player: P picks up, from the keyboard alone (focus followed into the new hand).
    await viewerOnTurn(page);
    state = (await snapshot(page)).state;
    await expect(hand.locator('button:focus')).toHaveCount(1);
    await page.keyboard.press('p');
    await waitForVersion(page, state.version);
    expect((await snapshot(page)).state.last).toMatchObject({ type: 'pickup', seat: state.turn });
  });

  test.describe('accessibility', () => {
    test('rearrange has no serious or critical violations', async ({ page }) => {
      await openTable(page);
      await expectNoSeriousViolations(page);
    });

    test('play has no serious or critical violations', async ({ page }) => {
      await openTable(page);
      await readyAllDirect(page);
      await advance(page, (s) => s.pile.length > 0);
      await viewerOnTurn(page);
      const { state } = await snapshot(page);
      const first = plays(state)[0];
      if (first) await cardButton(page, first.cards[0] as Card).click();
      await expectNoSeriousViolations(page);
    });

    test('finished has no serious or critical violations', async ({ page }) => {
      await openTable(page);
      await readyAllDirect(page);
      await advance(page, (s) => s.phase === 'finished');
      await expect(page.getByRole('group', { name: 'Game over' })).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoSeriousViolations(page);
    });
  });
});
