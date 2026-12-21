import { expect, test } from '@playwright/test';
import { rememberName } from '../screens/screens';
import { closeAll, deal, giveName, newPlayer, openTable, type Player } from './helpers';

/* Error and edge states (BUILD_PLAN.md §5, Session 11), with the house copy (§13). */

test('a lost connection shows the banner, which clears itself on reconnecting', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
  const [, bob] = players as [Player, Player];
  await openTable(players, 'seed=2&think=0');
  const banner = bob.page.getByTestId('connection-lost');
  await expect(banner).toHaveCount(0);

  await bob.ctx.setOffline(true);
  await expect(banner).toHaveText('Lost the connection. Trying again…', { timeout: 20_000 });
  await expect(bob.page.getByRole('status').filter({ has: banner })).toBeAttached();

  await bob.ctx.setOffline(false);
  await expect(banner).toHaveCount(0, { timeout: 30_000 });
  // Still seated, and the lobby still works.
  await expect(bob.page.getByRole('heading', { level: 1, name: /^Table / })).toBeVisible();
  await closeAll(players);
});

test('a full table turns a sixth player away politely', async ({ browser }) => {
  test.setTimeout(60_000);
  const players = [await newPlayer(browser, 'Alice')];
  const code = await openTable(players, 'seed=2&think=0', 4);
  const late = await newPlayer(browser, 'Eve');
  await late.page.goto(`/room/${code}`);
  await giveName(late.page, 'Eve');
  await expect(late.page.getByRole('heading', { level: 1, name: 'Table’s full' })).toBeVisible();
  await expect(late.page.getByText('Five’s the limit at this table.')).toBeVisible();
  await expect(late.page).toHaveTitle('Table’s full · Shithead');
  await closeAll([...players, late]);
});

test('a game in progress asks a newcomer to wait for the next round', async ({ browser }) => {
  test.setTimeout(60_000);
  const players = [await newPlayer(browser, 'Alice')];
  const code = await openTable(players, 'seed=2&think=0', 1);
  await deal(players);
  const late = await newPlayer(browser, 'Eve');
  await late.page.goto(`/room/${code}`);
  await giveName(late.page, 'Eve');
  await expect(
    late.page.getByRole('heading', { level: 1, name: 'Game in progress' }),
  ).toBeVisible();
  await closeAll([...players, late]);
});

test('the host leaving an empty lobby clears the table away', async ({ browser }) => {
  test.setTimeout(60_000);
  const players = [await newPlayer(browser, 'Alice')];
  const [host] = players as [Player];
  const code = await openTable(players, 'seed=2&think=0', 1);
  await host.page.getByRole('button', { name: 'Leave the table' }).click();
  await expect(host.page).toHaveURL(/\/$/);
  // The code now leads nowhere.
  await host.page.goto(`/room/${code}`);
  await expect(host.page.getByRole('heading', { level: 1, name: 'Wrong table' })).toBeVisible();
  await closeAll(players);
});

test('room codes and names are checked before going anywhere', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Join a table' }).click();
  await page.getByLabel('Room code').fill('AB1');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByText('Room codes are four letters, like KTRB.')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/name');
  await page.getByLabel('Your name').fill('    ');
  await page.getByRole('button', { name: 'That’s me' }).click();
  await expect(page.getByText('The landlord needs a name for the slate.')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveAttribute('aria-invalid', 'true');
});

test('an unknown path is the wrong door, with a way back', async ({ page }) => {
  await page.goto('/the-cellar');
  await expect(page.getByRole('heading', { level: 1, name: 'Wrong door' })).toBeVisible();
  await expect(page).toHaveTitle('Wrong door · Shithead');
  await page.getByRole('link', { name: 'Back to the bar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shithead' })).toBeVisible();
});

test('every route names its page', async ({ page }) => {
  await rememberName(page);
  for (const [path, title] of [
    ['/', 'Shithead'],
    ['/practice', 'Practice · Shithead'],
    ['/rules', 'House rules · Shithead'],
    ['/name', 'Your name · Shithead'],
    ['/styleguide', 'Styleguide · Shithead'],
    ['/room/ZZZZ', 'Wrong table · Shithead'],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
  }
});
