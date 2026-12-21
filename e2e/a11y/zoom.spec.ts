import { expect, test, type Page } from '@playwright/test';
import {
  gotoStatic,
  horizontalOverflow,
  practicePlay,
  practiceRearrange,
  STATIC_SCREENS,
} from '../screens/screens';

/*
 * DESIGN_STYLE.md §14 "Zoom": the layout survives 200% text zoom, and at 400% zoom
 * (320 CSS px wide) the phone layout applies. Text zoom is the browser's font-size
 * setting, which scales every rem: here, the root font size doubled.
 */

async function zoomText(page: Page) {
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
}

/** Every visible control can be scrolled into view and is not cut off sideways. */
async function expectControlsReachable(page: Page) {
  const width = page.viewportSize()?.width ?? 0;
  for (const control of await page.locator('main').getByRole('button').all()) {
    if (!(await control.isVisible())) continue;
    await control.scrollIntoViewIfNeeded();
    const b = await control.boundingBox();
    if (!b) continue;
    const name = (await control.getAttribute('aria-label')) ?? (await control.textContent());
    expect(b.x, `${name} starts off-screen`).toBeGreaterThanOrEqual(-1);
    expect(b.x + b.width, `${name} is cut off`).toBeLessThanOrEqual(width + 1);
  }
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('320px wide (400% zoom)', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('static screens neither scroll sideways nor clip controls', async ({ page }) => {
    for (const screen of STATIC_SCREENS) {
      await gotoStatic(page, screen);
      expect(await horizontalOverflow(page), `${screen.id} scrolls sideways`).toBe(0);
      await expectControlsReachable(page);
    }
  });

  test('the table uses the phone layout and fits', async ({ page }) => {
    await practiceRearrange(page, 4);
    await expect(page.getByRole('region', { name: 'The table' })).toHaveAttribute(
      'data-breakpoint',
      'phone',
    );
    expect(await horizontalOverflow(page)).toBe(0);
    await page.getByRole('button', { name: 'Ready', exact: true }).click();
    await expect(page.locator('[data-phase="play"]')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
    const actions = page.getByRole('group', { name: 'Actions' });
    await expect(actions.getByRole('button', { name: 'Pick up' })).toBeInViewport();
  });
});

test.describe('200% text zoom', () => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 375, height: 812 },
  ]) {
    test(`static screens at ${viewport.width}px stay usable`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const screen of STATIC_SCREENS) {
        await gotoStatic(page, screen);
        await zoomText(page);
        expect(await horizontalOverflow(page), `${screen.id} scrolls sideways`).toBe(0);
        await expectControlsReachable(page);
      }
    });

    test(`the table at ${viewport.width}px keeps its actions on screen`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await practicePlay(page, 2);
      await zoomText(page);
      expect(await horizontalOverflow(page)).toBe(0);
      const actions = page.getByRole('group', { name: 'Actions' });
      await expect(actions.getByRole('button', { name: /^Play/ })).toBeInViewport();
      await expect(actions.getByRole('button', { name: 'Pick up' })).toBeInViewport();
      await expect(page.getByRole('group', { name: 'Your hand' })).toBeInViewport({ ratio: 0.5 });
    });
  }
});
