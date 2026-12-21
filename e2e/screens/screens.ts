import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { GameState, SeatId } from '../../src/engine';
import { advance, openTable as openDevTable, readyAllDirect, snapshot } from '../table/table';

/*
 * Shared steps that bring a page to each screen and state (Session 11: accessibility
 * audit, responsive QA, zoom). Live tables use e2e/room/helpers.ts.
 */

export const NAME_KEY = 'shithead.name';

/** Stores a name, as if the player had been here before. */
export async function rememberName(page: Page, name = 'Sam') {
  await page.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key as string, value as string);
      } catch {
        // about:blank has no storage; the next page sets it.
      }
    },
    [NAME_KEY, name],
  );
}

/** Static screens: path and the heading that says it has rendered. */
export const STATIC_SCREENS = [
  { id: 'home', path: '/', heading: 'Shithead' },
  { id: 'name', path: '/name', heading: /Who’s drinking\?|Change your name/ },
  { id: 'practice-setup', path: '/practice', heading: 'Practice' },
  { id: 'rules', path: '/rules', heading: 'House rules' },
  { id: 'not-found', path: '/no-such-door', heading: 'Wrong door' },
  { id: 'room-not-found', path: '/room/ZZZZ', heading: 'Wrong table', needsName: true },
] as const;

export async function gotoStatic(page: Page, screen: (typeof STATIC_SCREENS)[number]) {
  if ('needsName' in screen) await rememberName(page);
  await page.goto(screen.path);
  await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

interface PracticeSnap {
  state: GameState;
  viewerSeat: SeatId;
}

export function practiceSnapshot(page: Page): Promise<PracticeSnap> {
  return page.evaluate(() => {
    const p = (window as unknown as { __practice?: { driver: { value: unknown } } }).__practice;
    if (!p) throw new Error('No practice game');
    return JSON.parse(JSON.stringify(p.driver.value)) as PracticeSnap;
  });
}

/** A seeded practice game against `bots` instant bots, in the rearrange phase. */
export async function practiceRearrange(page: Page, bots = 2, seed = 5) {
  await page.goto(`/practice?seed=${seed}&think=0`);
  await page.getByLabel('Your name').fill('Sam');
  await page
    .getByRole('group', { name: 'Bots at the table' })
    .getByRole('radio', { name: String(bots), exact: true })
    .check();
  await page.getByRole('button', { name: 'Deal me in' }).click();
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();
  await expect(page.getByText('Set out your table cards').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The same game in play, once you are ready. */
export async function practicePlay(page: Page, bots = 2, seed = 5) {
  await practiceRearrange(page, bots, seed);
  await page.getByRole('button', { name: 'Ready', exact: true }).click();
  await expect.poll(async () => (await practiceSnapshot(page)).state.phase).toBe('play');
  await expect(page.locator('[data-phase="play"]')).toBeVisible();
}

/** A dev-table game played straight through the driver to its end. */
export async function finishedTable(page: Page, players = 3) {
  await openDevTable(page, { players });
  await readyAllDirect(page);
  await advance(page, (s) => s.phase === 'finished', 800);
  await expect(page.getByRole('group', { name: 'Game over' })).toBeVisible();
  return snapshot(page);
}

/** Fails on any serious or critical axe violation, listing them. */
export async function expectNoSeriousViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5),
    }));
  expect(serious, `${label}: ${JSON.stringify(serious, null, 2)}`).toEqual([]);
}

/** Widest element overflow past the viewport's right edge, in px (0 when none). */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollWidth - doc.clientWidth);
  });
}
