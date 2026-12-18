import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Rooms and lobby against the emulators (BUILD_PLAN.md §5, Session 8).
 * Each browser context is a separate anonymous player.
 */

async function giveName(page: Page, name: string) {
  await expect(page.getByRole('heading', { level: 1, name: 'Who’s drinking?' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'That’s me' }).click();
}

const seat = (page: Page, name: string) =>
  page.locator('li[data-seat]').filter({ has: page.getByText(name, { exact: true }) });

test.describe('Rooms', () => {
  test('two players share a lobby, a bot joins, one leaves, a link brings a third', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    const c = await ctxC.newPage();

    // A starts a table.
    await a.goto('/');
    await a.getByRole('button', { name: 'Start a table' }).click();
    await giveName(a, 'Alice');
    await expect(a).toHaveURL(/\/room\/[A-HJ-NP-Z]{4}$/);
    const code = (await a.getByTestId('room-code').textContent())?.trim() ?? '';
    expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    await expect(a.getByText('Pull up a chair — share the code below')).toBeVisible();
    await expect(a.getByRole('button', { name: 'Start game' })).toBeDisabled();

    // B joins by typing the code.
    await b.goto('/');
    await b.getByRole('button', { name: 'Join a table' }).click();
    await b.getByLabel('Room code').fill(code.toLowerCase());
    await b.getByRole('button', { name: 'Join', exact: true }).click();
    await giveName(b, 'Bob');
    await expect(b).toHaveURL(new RegExp(`/room/${code}$`));

    // Both lobbies show both players, online.
    for (const page of [a, b]) {
      await expect(seat(page, 'Alice')).toHaveAttribute('data-presence', 'online');
      await expect(seat(page, 'Bob')).toHaveAttribute('data-presence', 'online');
    }
    await expect(b.getByText('Pull up a chair — share the code below')).toBeVisible();
    await expect(b.getByRole('button', { name: 'Add bot' })).toHaveCount(0);
    await expect(a.getByRole('button', { name: 'Start game' })).toBeEnabled();

    // A adds a bot; everyone sees it.
    await a.getByRole('button', { name: 'Add bot' }).click();
    for (const page of [a, b]) {
      await expect(seat(page, 'Landlord')).toHaveAttribute('data-presence', 'bot');
      await expect(seat(page, 'Landlord').getByText('Bot', { exact: true })).toBeVisible();
    }

    // B closes their page; A sees B step outside.
    await b.close();
    await expect(seat(a, 'Bob')).toHaveAttribute('data-presence', 'away', { timeout: 15_000 });
    await expect(seat(a, 'Bob').getByText('Stepped outside')).toBeVisible();

    // A third player follows the link.
    await c.goto(`/room/${code}`);
    await giveName(c, 'Carol');
    await expect(c).toHaveURL(new RegExp(`/room/${code}$`));
    await expect(seat(c, 'Carol')).toHaveAttribute('data-presence', 'online');
    await expect(seat(c, 'Alice')).toBeVisible();
    await expect(seat(a, 'Carol')).toHaveAttribute('data-presence', 'online');

    // The lobby passes an accessibility check.
    const results = await new AxeBuilder({ page: a }).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);

    // Carol leaves; her chair empties for everyone.
    await c.getByRole('button', { name: 'Leave the table' }).click();
    await expect(c).toHaveURL(/\/$/);
    await expect(seat(a, 'Carol')).toHaveCount(0);

    await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
  });

  test('a code with no table gets a polite refusal', async ({ page }) => {
    await page.goto('/room/ZZZZ');
    await giveName(page, 'Dot');
    await expect(page.getByRole('heading', { level: 1, name: 'Wrong table' })).toBeVisible();
  });

  test('Home and Practice do not load Firebase', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (req) => {
      if (req.resourceType() === 'script') scripts.push(req.url());
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Shithead' })).toBeVisible();
    await page.getByRole('button', { name: 'Practice' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Practice' })).toBeVisible();
    expect(scripts.filter((url) => /\/assets\/(net|Room|NewTable)-/.test(url))).toEqual([]);
  });
});
