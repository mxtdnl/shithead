import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { closeAll, deal, newPlayer, openTable, type Player } from '../room/helpers';
import {
  finishedTable,
  gotoStatic,
  horizontalOverflow,
  practicePlay,
  practiceRearrange,
  STATIC_SCREENS,
} from '../screens/screens';

/*
 * Responsive QA (BUILD_PLAN.md §5, Session 11): every screen at the four reference sizes.
 * Each screenshot is attached to the report for review; the assertions catch sideways
 * scrolling, chrome clipped off-screen and controls drawn over the seats.
 */

const SIZES = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

async function shoot(page: Page, info: TestInfo, name: string, fullPage = true) {
  const size = page.viewportSize();
  const file = info.outputPath(`${name}-${size?.width}x${size?.height}.png`);
  await page.screenshot({ path: file, fullPage, animations: 'disabled', caret: 'hide' });
  await info.attach(`${name} ${size?.width}×${size?.height}`, {
    path: file,
    contentType: 'image/png',
  });
}

async function box(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('Not visible');
  return b;
}

async function expectOnScreen(page: Page, l: Locator) {
  const b = await box(l);
  const vp = page.viewportSize();
  if (!vp) throw new Error('No viewport');
  expect(b.x).toBeGreaterThanOrEqual(-1);
  expect(b.y).toBeGreaterThanOrEqual(-1);
  expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** The table's chrome buttons sit on screen and clear of every seat plaque and the pile. */
async function expectTableChromeClear(page: Page) {
  const chrome = page.locator('main').getByRole('button', {
    name: /^(House rules|Sound settings|Sound|Leave the table|Scores and chat)/,
  });
  const targets = [
    ...(await page.getByRole('region', { name: /'s seat$/ }).all()),
    page.locator('[data-motion-anchor="pile"]'),
  ];
  for (const button of await chrome.all()) {
    if (!(await button.isVisible())) continue;
    await expectOnScreen(page, button);
    const b = await box(button);
    for (const t of targets) {
      const label = (await button.getAttribute('aria-label')) ?? 'button';
      expect(overlaps(b, await box(t)), `${label} overlaps a seat or the pile`).toBe(false);
    }
  }
}

for (const size of SIZES) {
  test.describe(`Screens at ${size.width}×${size.height}`, () => {
    test.use({ viewport: size });
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('static screens fit the width', async ({ page }, info) => {
      for (const screen of STATIC_SCREENS) {
        await gotoStatic(page, screen);
        expect(await horizontalOverflow(page), `${screen.id} scrolls sideways`).toBe(0);
        await shoot(page, info, screen.id);
      }
      await page.goto('/styleguide');
      await expect(page.getByRole('heading', { level: 1, name: 'Styleguide' })).toBeVisible();
      await shoot(page, info, 'styleguide', false);
    });

    test('practice table: rearrange and play', async ({ page }, info) => {
      await practiceRearrange(page, 4);
      expect(await horizontalOverflow(page)).toBe(0);
      await expectOnScreen(page, page.getByRole('button', { name: 'Ready', exact: true }));
      await expectTableChromeClear(page);
      await shoot(page, info, 'table-rearrange', false);

      await page.getByRole('button', { name: 'Ready', exact: true }).click();
      await expect(page.locator('[data-phase="play"]')).toBeVisible();
      await expectOnScreen(page, page.getByRole('group', { name: 'Actions' }));
      await expectTableChromeClear(page);
      await shoot(page, info, 'table-play', false);

      await page.getByRole('button', { name: 'House rules' }).click();
      const rules = page.getByRole('dialog', { name: 'House rules' });
      await expect(rules).toBeVisible();
      // Let the drawer finish sliding in before measuring it.
      await rules.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      await expectOnScreen(page, rules.getByRole('button', { name: 'Close', exact: true }));
      await shoot(page, info, 'table-rules', false);
    });

    test('practice table: two players, play', async ({ page }, info) => {
      await practicePlay(page, 1);
      await expectTableChromeClear(page);
      await shoot(page, info, 'table-play-2', false);
    });

    test('table: finished', async ({ page }, info) => {
      await finishedTable(page);
      const sign = page.getByRole('group', { name: 'Game over' });
      await expectOnScreen(page, sign.getByRole('button', { name: 'Rematch' }));
      await expectOnScreen(page, sign.getByRole('button', { name: 'Leave' }));
      await shoot(page, info, 'table-finished', false);
    });

    test('lobby: host and guest', async ({ browser }, info) => {
      test.setTimeout(90_000);
      const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
      for (const p of players) await p.page.setViewportSize(size);
      const [host, guest] = players as [Player, Player];
      await openTable(players, 'seed=4&think=0', 1);
      for (const [who, p] of [
        ['lobby-host', host],
        ['lobby-guest', guest],
      ] as const) {
        expect(await horizontalOverflow(p.page), `${who} scrolls sideways`).toBe(0);
        await shoot(p.page, info, who);
      }
      await deal(players);
      await expectTableChromeClear(guest.page);
      await shoot(guest.page, info, 'live-table-rearrange', false);
      await closeAll(players);
    });
  });
}
