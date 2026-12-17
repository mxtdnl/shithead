import { expect, type Page } from '@playwright/test';

/** Opens the styleguide and scrolls the scene stage to fill the viewport. */
export async function openScene(
  page: Page,
  opts: { reducedMotion?: boolean; query?: string } = {},
) {
  if (opts.reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/styleguide${opts.query ?? ''}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Styleguide' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await showStage(page);
}

export async function showStage(page: Page) {
  await page
    .locator('[data-scene-stage]')
    .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
}

export async function choosePlayers(page: Page, n: number) {
  const button = page
    .getByRole('group', { name: 'Players' })
    .getByRole('button', { name: `${n} players` });
  await button.evaluate((el: HTMLElement) => el.click());
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-scene-stage] [aria-label="The table"]')).toHaveAttribute(
    'data-players',
    String(n),
  );
  await showStage(page);
}

/** Clicks a motion button without scrolling the stage away. */
export async function trigger(page: Page, name: string) {
  await page
    .getByRole('group', { name: 'Motion' })
    .getByRole('button', { name, exact: true })
    .evaluate((el: HTMLElement) => el.click());
}
