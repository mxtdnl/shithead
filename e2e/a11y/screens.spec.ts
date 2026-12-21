import { expect, test } from '@playwright/test';
import { closeAll, deal, newPlayer, openTable, type Player } from '../room/helpers';
import {
  expectNoSeriousViolations,
  finishedTable,
  gotoStatic,
  practicePlay,
  practiceRearrange,
  rememberName,
  STATIC_SCREENS,
} from '../screens/screens';

/*
 * Accessibility audit (BUILD_PLAN.md §5, Session 11): axe on every screen and state,
 * with no serious or critical violations. The styleguide has its own spec.
 */

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const screen of STATIC_SCREENS) {
  test(`${screen.id} passes axe`, async ({ page }) => {
    await gotoStatic(page, screen);
    await expectNoSeriousViolations(page, screen.id);
  });
}

test('Name, when changing a remembered name, passes axe', async ({ page }) => {
  await rememberName(page);
  await page.goto('/name?next=%2F');
  await expect(page.getByRole('heading', { level: 1, name: 'Change your name' })).toBeVisible();
  // Its validation message too.
  await page.getByLabel('Your name').fill('   ');
  await page.getByRole('button', { name: 'That’s me' }).click();
  await expect(page.getByText('The landlord needs a name for the slate.')).toBeVisible();
  await expectNoSeriousViolations(page, 'name with error');
});

test('Home with the join form open passes axe', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Join a table' }).click();
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByText('Room codes are four letters, like KTRB.')).toBeVisible();
  await expectNoSeriousViolations(page, 'home join form');
});

test('Table (practice): rearrange, play, the rules drawer and the leave flow pass axe', async ({
  page,
}) => {
  await practiceRearrange(page, 3);
  await expectNoSeriousViolations(page, 'table rearrange');
  await page.getByRole('button', { name: 'Ready', exact: true }).click();
  await expect(page.locator('[data-phase="play"]')).toBeVisible();
  await expectNoSeriousViolations(page, 'table play');

  await page.getByRole('button', { name: 'House rules' }).click();
  const rules = page.getByRole('dialog', { name: 'House rules' });
  await expect(rules.getByRole('heading', { name: 'The specials' })).toBeVisible();
  await expectNoSeriousViolations(page, 'table rules drawer');
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page.getByRole('button', { name: 'House rules' })).toBeFocused();
});

test('Table (practice) on a phone: play and the sheet pass axe', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await practicePlay(page, 4);
  await expectNoSeriousViolations(page, 'phone table play');
  await page.getByRole('button', { name: 'Scores and chat' }).click();
  await expect(page.getByRole('dialog', { name: 'Scores and chat' })).toBeVisible();
  await expectNoSeriousViolations(page, 'phone sheet');
});

test('Table: finished passes axe', async ({ page }) => {
  await finishedTable(page);
  await expectNoSeriousViolations(page, 'table finished');
});

test('Lobby (host and guest) and a live table pass axe', async ({ browser }) => {
  test.setTimeout(90_000);
  const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
  const [host, guest] = players as [Player, Player];
  await openTable(players, 'seed=4&think=0', 1);
  await expectNoSeriousViolations(host.page, 'lobby host');
  await expectNoSeriousViolations(guest.page, 'lobby guest');
  await deal(players);
  await expectNoSeriousViolations(guest.page, 'live table rearrange');
  await guest.page.getByRole('button', { name: 'Leave the table' }).click();
  await expect(guest.page.getByRole('dialog', { name: 'Leave the table?' })).toBeVisible();
  await expectNoSeriousViolations(guest.page, 'leave dialog');
  await closeAll(players);
});
