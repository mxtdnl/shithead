import { expect, type Page } from '@playwright/test';

/** Sections of /styleguide, each captured as its own baseline (one full page is too tall to diff well). */
export const SECTIONS = [
  'colour',
  'type',
  'space',
  'elevation',
  'materials',
  'icons',
  'card-states',
  'cards',
  'buttons',
  'inputs',
  'seats',
  'pile',
  'feedback',
  'overlays',
  'signs',
  'chat',
  'scene',
] as const;

export async function openStyleguide(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/styleguide');
  await expect(page.getByRole('heading', { level: 1, name: 'Styleguide' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

export async function snapshotSections(page: Page) {
  for (const id of SECTIONS) {
    const section = page.locator(`[data-visual="${id}"]`);
    await section.scrollIntoViewIfNeeded();
    // Soft, so one run reports every section that differs.
    await expect.soft(section).toHaveScreenshot(`${id}.png`);
  }
}
