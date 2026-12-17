import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Styleguide accessibility', () => {
  test('has no serious or critical violations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/styleguide');
    await expect(page.getByRole('heading', { level: 1, name: 'Styleguide' })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });

  test('the modal traps focus and returns it to its opener', async ({ page }) => {
    await page.goto('/styleguide');
    const opener = page.getByRole('button', { name: 'Open modal' });
    await opener.click();
    const dialog = page
      .getByRole('dialog', { name: 'Leave the table?' })
      .and(page.locator('[aria-modal="true"]'));
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});
