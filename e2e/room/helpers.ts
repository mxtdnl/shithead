import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

/* Shared steps for live tables against the emulators (Sessions 9–10). */

export async function giveName(page: Page, name: string) {
  await expect(page.getByRole('heading', { level: 1, name: 'Who’s drinking?' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'That’s me' }).click();
}

export const lobbySeat = (page: Page, name: string) =>
  page.locator('li[data-seat]').filter({ has: page.getByText(name, { exact: true }) });

export const plaque = (page: Page, name: string) =>
  page.getByRole('region', { name: `${name}'s seat` });

export interface Player {
  ctx: BrowserContext;
  page: Page;
  name: string;
}

export async function newPlayer(browser: Browser, name: string): Promise<Player> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return { ctx, page, name };
}

/**
 * The host opens a table, then everyone sits down via `/room/CODE?query` (the query only
 * matters to the host, whose client is the referee: it runs the bots and the takeovers).
 */
export async function openTable(players: Player[], query: string, bots = 0): Promise<string> {
  const [host, ...guests] = players;
  if (!host) throw new Error('No host');
  await host.page.goto('/');
  await host.page.getByRole('button', { name: 'Start a table' }).click();
  await giveName(host.page, host.name);
  await expect(host.page).toHaveURL(/\/room\/[A-HJ-NP-Z]{4}$/);
  const code = (await host.page.getByTestId('room-code').textContent())?.trim() ?? '';
  // Reload with the test hooks: the seat is resumed.
  await host.page.goto(`/room/${code}?${query}`);
  await expect(lobbySeat(host.page, host.name)).toBeVisible();
  for (const guest of guests) {
    await guest.page.goto(`/room/${code}?${query}`);
    await giveName(guest.page, guest.name);
    await expect(lobbySeat(host.page, guest.name)).toHaveAttribute('data-presence', 'online');
  }
  for (let i = 0; i < bots; i++) {
    await host.page.getByRole('button', { name: 'Add bot' }).click();
  }
  await expect(host.page.locator('li[data-presence="bot"]')).toHaveCount(bots);
  return code;
}

export async function deal(players: Player[]) {
  const host = players[0] as Player;
  await host.page.getByRole('button', { name: 'Start game' }).click();
  for (const { page } of players) {
    await expect(page.getByText('Set out your table cards').first()).toBeVisible();
  }
}

export async function closeAll(players: Player[]) {
  await Promise.all(players.map((p) => p.ctx.close()));
}
