import { expect, test, type Page } from '@playwright/test';

/* Sound settings and the AudioContext (DESIGN_STYLE.md §12, BUILD_PLAN.md §5 Session 10). */

declare global {
  interface Window {
    __audioContexts?: number;
  }
}

/** Counts every AudioContext the page makes (installed before any app script runs). */
async function spyOnAudio(page: Page) {
  await page.addInitScript(() => {
    window.__audioContexts = 0;
    const Original = window.AudioContext;
    class Spy extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        window.__audioContexts = (window.__audioContexts ?? 0) + 1;
      }
    }
    window.AudioContext = Spy;
  });
}

const contexts = (page: Page) => page.evaluate(() => window.__audioContexts ?? 0);

test('no AudioContext exists before the first gesture; one after it', async ({ page }) => {
  await spyOnAudio(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start a table' })).toBeVisible();
  // Load, render and idle: still nothing.
  await page.waitForTimeout(500);
  expect(await contexts(page)).toBe(0);

  await page.getByRole('button', { name: 'Practice' }).click();
  await expect.poll(() => contexts(page)).toBe(1);
  // Further gestures reuse it.
  await page.mouse.click(5, 5);
  await page.keyboard.press('Tab');
  expect(await contexts(page)).toBe(1);
});

test('sound settings persist across a reload', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Sound settings' });
  await button.click();
  const panel = page.getByRole('group', { name: 'Sound settings' });
  await expect(panel.getByRole('switch', { name: 'Sound' })).toBeChecked();
  await expect(panel.getByRole('slider', { name: 'Sound volume' })).toHaveValue('80');
  await expect(panel.getByRole('switch', { name: 'Effects' })).toBeChecked();
  await expect(panel.getByRole('slider', { name: 'Effects volume' })).toHaveValue('70');
  await expect(panel.getByRole('switch', { name: 'Fire and room' })).not.toBeChecked();

  await panel.getByRole('switch', { name: 'Fire and room' }).check();
  await panel.getByRole('slider', { name: 'Effects volume' }).fill('40');
  await panel.getByRole('switch', { name: 'Sound' }).uncheck();
  await expect(page.getByRole('button', { name: 'Sound settings (muted)' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Sound settings (muted)' }).click();
  await expect(panel.getByRole('switch', { name: 'Sound' })).not.toBeChecked();
  await expect(panel.getByRole('slider', { name: 'Effects volume' })).toHaveValue('40');
  await expect(panel.getByRole('switch', { name: 'Fire and room' })).toBeChecked();

  // The same settings on the table.
  await page.goto('/practice?seed=1&think=0');
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Deal me in' }).click();
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();
  await page.getByRole('button', { name: 'Sound settings (muted)' }).click();
  await expect(panel.getByRole('switch', { name: 'Fire and room' })).toBeChecked();
  await panel.getByRole('switch', { name: 'Sound' }).check();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Sound settings', exact: true })).toBeFocused();
});
