import { expect, test, type Page } from '@playwright/test';
import { legalMoves, type GameState, type Move, type SeatId } from '../../src/engine';
import { cardButton } from '../table/table';

interface PracticeSnap {
  state: GameState;
  viewerSeat: SeatId;
}

declare global {
  interface Window {
    __practice?: { driver: { value: unknown } };
  }
}

function snapshot(page: Page): Promise<PracticeSnap> {
  return page.evaluate(() => {
    const p = window.__practice;
    if (!p) throw new Error('No practice game');
    return JSON.parse(JSON.stringify(p.driver.value)) as PracticeSnap;
  });
}

async function startPractice(page: Page, bots: number, seed: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).click();
  await expect(page).toHaveURL(/\/practice$/);
  // Test builds only: seeded deals and instant bots.
  await page.goto(`/practice?seed=${seed}&think=0`);
  await page.getByLabel('Your name').fill('Sam');
  await page
    .getByRole('group', { name: 'Bots at the table' })
    .getByRole('radio', { name: String(bots), exact: true })
    .check();
  await page.getByRole('button', { name: 'Deal me in' }).click();
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();
}

/** Makes `move` through the UI, then waits for the game to move on. */
async function playThroughUi(page: Page, move: Move, version: number) {
  if (move.type === 'play') {
    for (const card of move.cards) await cardButton(page, card).click();
    await page
      .getByRole('group', { name: 'Actions' })
      .getByRole('button', { name: /^Play/ })
      .click();
  } else if (move.type === 'pickup') {
    await page.getByRole('button', { name: 'Pick up', exact: true }).click();
  } else if (move.type === 'playDown') {
    await page
      .getByRole('button', { name: new RegExp(`^Face-down card ${move.slot + 1} of 3`) })
      .click();
  } else {
    throw new Error(`Not a play move: ${move.type}`);
  }
  await expect.poll(async () => (await snapshot(page)).state.version).toBeGreaterThan(version);
}

/**
 * Plays the human seat: Ready in the rearrange phase, then always the first
 * legal move through the UI, until the game ends. Bots play themselves.
 */
async function playToTheEnd(page: Page, maxTurns = 400) {
  await page.getByRole('button', { name: 'Ready', exact: true }).click();
  for (let turns = 0; turns < maxTurns; turns++) {
    // Wait until it is our turn or the game is over.
    await expect
      .poll(async () => {
        const { state, viewerSeat } = await snapshot(page);
        return state.phase === 'finished' || (state.phase === 'play' && state.turn === viewerSeat);
      })
      .toBe(true);
    const { state, viewerSeat } = await snapshot(page);
    if (state.phase === 'finished') return state;
    const move = legalMoves(state, viewerSeat)[0];
    if (!move) throw new Error('No legal move on our turn');
    await playThroughUi(page, move, state.version);
  }
  throw new Error(`No winner after ${maxTurns} turns`);
}

for (const { bots, seed } of [
  { bots: 1, seed: 7 },
  { bots: 4, seed: 21 },
]) {
  test(`Practice vs ${bots} bot${bots > 1 ? 's' : ''}: a full game, then a rematch`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await startPractice(page, bots, seed);
    const first = await snapshot(page);
    expect(first.state.order).toHaveLength(bots + 1);
    expect(first.state.phase).toBe('rearrange');

    const finished = await playToTheEnd(page);
    expect(finished.winner).not.toBeNull();
    const sign = page.getByRole('group', { name: 'Game over' });
    await expect(sign).toBeVisible();
    await expect(sign.getByRole('heading', { name: /wins!$/ })).toBeVisible();

    // Rematch deals a new game at the same table.
    await sign.getByRole('button', { name: 'Rematch' }).click();
    await expect(sign).toBeHidden();
    await expect(page.getByText('Set out your table cards').first()).toBeVisible();
    const next = await snapshot(page);
    expect(next.state.phase).toBe('rearrange');
    expect(next.state.order).toHaveLength(bots + 1);
    expect(next.state.version).toBe(1);

    // The new game plays on.
    await page.getByRole('button', { name: 'Ready', exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).state.phase).toBe('play');
  });
}

test('Leave returns home after a game', async ({ page }) => {
  test.setTimeout(180_000);
  await startPractice(page, 2, 3);
  await playToTheEnd(page);
  await page
    .getByRole('group', { name: 'Game over' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Shithead' })).toBeVisible();
});

test('the practice route loads no Firebase code', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', async (res) => {
    if (res.request().resourceType() === 'script') scripts.push(await res.text());
  });
  await page.goto('/practice');
  await expect(page.getByRole('heading', { level: 1, name: 'Practice' })).toBeVisible();
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Deal me in' }).click();
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();
  expect(scripts.length).toBeGreaterThan(0);
  for (const js of scripts) {
    expect(js).not.toMatch(/firebaseio|identitytoolkit|@firebase\/app/);
  }
});
