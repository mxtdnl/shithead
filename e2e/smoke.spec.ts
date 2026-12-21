import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Home', () => {
  test('shows the wordmark and the three ways in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Shithead' })).toBeVisible();
    for (const name of ['Start a table', 'Join a table', 'Practice']) {
      await expect(page.getByRole('button', { name })).toBeVisible();
    }
  });

  test('has no serious or critical accessibility violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
});

test.describe('Meta', () => {
  test('theme colour, icons, manifest and Open Graph tags', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1c120b');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Shithead/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /.+/);
    for (const href of [
      '/favicon.svg',
      '/apple-touch-icon.png',
      '/icon-192.png',
      '/icon-512.png',
    ]) {
      expect((await request.get(href)).ok(), href).toBe(true);
    }
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      'href',
      '/apple-touch-icon.png',
    );
    const manifest = await (await request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({
      name: 'Shithead',
      theme_color: '#1c120b',
      display: 'standalone',
    });
    // No service worker: the manifest is for the home-screen icon only.
    expect(await page.evaluate(() => navigator.serviceWorker?.controller ?? null)).toBeNull();
  });
});
