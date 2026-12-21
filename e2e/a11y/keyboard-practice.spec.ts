import { expect, test, type Page } from '@playwright/test';
import { legalMoves, type Move } from '../../src/engine';
import { practiceSnapshot } from '../screens/screens';

/*
 * Keyboard only (DESIGN_STYLE.md §14): a whole practice game, from the setup form to
 * the winner's sign and a rematch, without a single click. The test reads the game state
 * to choose moves, but every action goes through the keyboard: Tab into a row, ←/→ and
 * Home to move, Space to select, Enter to play, P to pick up.
 */

interface Focused {
  row: string | null;
  key: string | null;
  label: string | null;
  inPlayArea: boolean;
}

function focused(page: Page): Promise<Focused> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      row: el?.closest('[role="group"]')?.getAttribute('aria-label') ?? null,
      key: el?.getAttribute('data-motion-key') ?? null,
      label: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? null,
      inPlayArea: !!el?.closest('[data-source]'),
    };
  });
}

/** Presses Tab until `where` holds for the focused element. */
async function tabTo(page: Page, where: (f: Focused) => boolean, what: string) {
  for (let i = 0; i < 80; i++) {
    if (where(await focused(page))) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not Tab to ${what}`);
}

const isTableRow = (row: string | null) => row !== null && /^Your (upcards|downcards)/.test(row);

/** Moves within the focused row to the card with `key`, from the first card. */
async function arrowTo(page: Page, key: string) {
  await page.keyboard.press('Home');
  for (let i = 0; i < 60; i++) {
    if ((await focused(page)).key === key) return;
    await page.keyboard.press('ArrowRight');
  }
  throw new Error(`Card ${key} not found with the arrow keys`);
}

async function playByKeyboard(page: Page, move: Move) {
  if (move.type === 'pickup') {
    await tabTo(page, (f) => f.inPlayArea && f.row !== null, 'your cards');
    await page.keyboard.press('p');
    return;
  }
  if (move.type === 'playDown') {
    await tabTo(page, (f) => isTableRow(f.row), 'your downcards');
    await arrowTo(page, (await focused(page)).key?.replace(/:\d$/, `:${move.slot}`) ?? '');
    await page.keyboard.press('Enter');
    return;
  }
  if (move.type !== 'play') throw new Error(`Unexpected move ${move.type}`);
  const { state, viewerSeat } = await practiceSnapshot(page);
  const fromHand = state.players[viewerSeat].hand.length > 0;
  await tabTo(
    page,
    (f) => (fromHand ? f.row === 'Your hand' : isTableRow(f.row)),
    fromHand ? 'your hand' : 'your upcards',
  );
  for (const card of move.cards) {
    await arrowTo(page, card);
    await page.keyboard.press('Space');
  }
  await page.keyboard.press('Enter');
}

test('a full practice game, keyboard only', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/practice?seed=11&think=0');
  await expect(page.getByRole('heading', { level: 1, name: 'Practice' })).toBeVisible();

  // Setup: name, two bots, deal.
  const name = page.getByLabel('Your name');
  for (let i = 0; i < 10 && !(await name.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(name).toBeFocused();
  await page.keyboard.type('Sam');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: '1', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Deal me in' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();

  // Rearrange: Tab to Ready.
  const ready = page.getByRole('button', { name: 'Ready', exact: true });
  for (let i = 0; i < 40 && !(await ready.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(ready).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await practiceSnapshot(page)).state.phase).toBe('play');

  const kinds = new Set<string>();
  for (let turn = 0; turn < 400; turn++) {
    await expect
      .poll(async () => {
        const { state, viewerSeat } = await practiceSnapshot(page);
        return state.phase === 'finished' || state.turn === viewerSeat;
      })
      .toBe(true);
    const { state, viewerSeat } = await practiceSnapshot(page);
    if (state.phase === 'finished') break;
    const moves = legalMoves(state, viewerSeat);
    // Play the largest legal set (lowest rank on a tie), else a downcard, else pick up.
    const plays = moves.filter((m) => m.type === 'play');
    const move =
      plays.sort((a, b) => b.cards.length - a.cards.length)[0] ??
      moves.find((m) => m.type === 'playDown') ??
      moves[0];
    if (!move) throw new Error('No legal move');
    kinds.add(move.type);
    await playByKeyboard(page, move);
    await expect
      .poll(async () => (await practiceSnapshot(page)).state.version)
      .toBeGreaterThan(state.version);
  }

  const { state } = await practiceSnapshot(page);
  expect(state.phase).toBe('finished');
  expect(kinds.has('play')).toBe(true);

  // The sign takes focus: Enter on Rematch deals again.
  const sign = page.getByRole('group', { name: 'Game over' });
  await expect(sign.getByRole('button', { name: 'Rematch' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Set out your table cards').first()).toBeVisible();
});
