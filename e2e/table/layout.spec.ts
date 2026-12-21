import { expect, test, type Locator, type Page } from '@playwright/test';
import { advance, openTable, readyAllDirect, viewerOnTurn } from './table';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

async function box(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('Not visible');
  return b;
}

async function expectOnScreen(page: Page, l: Locator) {
  const b = await box(l);
  const vp = page.viewportSize();
  if (!vp) throw new Error('No viewport');
  expect(b.x).toBeGreaterThanOrEqual(-1);
  expect(b.y).toBeGreaterThanOrEqual(-1);
  expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
}

async function expectApart(a: Locator, b: Locator) {
  const x = await box(a);
  const y = await box(b);
  const overlap =
    x.x < y.x + y.width && y.x < x.x + x.width && x.y < y.y + y.height && y.y < x.y + x.height;
  expect(overlap).toBe(false);
}

for (const size of SIZES) {
  test.describe(`Table layout at ${size.width}×${size.height}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const players of [2, 5]) {
      test(`${players} players: rearrange and play fit on one screen`, async ({ page }) => {
        await openTable(page, { players });
        const scene = page.getByRole('region', { name: 'The table' });
        await expect(scene).toHaveAttribute('data-breakpoint', size.name);
        const status = page.getByText('Anything goes', { exact: true });
        const tray = page.getByRole('region', { name: 'Set out your table cards' });
        await expectOnScreen(page, tray);
        await expectApart(tray, status);
        await expectOnScreen(page, page.getByRole('button', { name: 'Ready', exact: true }));

        await readyAllDirect(page);
        await advance(page, (s) => s.pile.length > 0);
        await viewerOnTurn(page);
        const actions = page.getByRole('group', { name: 'Actions' });
        await expectOnScreen(page, actions);
        await expectOnScreen(page, page.getByRole('group', { name: 'Your hand' }));
        await expectApart(page.getByRole('group', { name: 'Your table cards' }), actions);
        await expectApart(page.locator('[data-motion-anchor="pile"]'), actions);
        for (const plaque of await page.getByRole('region', { name: /'s seat$/ }).all()) {
          await expectOnScreen(page, plaque);
        }
      });
    }

    test('scores and chat: rail, drawer or bottom sheet', async ({ page }) => {
      await openTable(page);
      if (size.name === 'desktop') {
        await expect(page.getByRole('complementary', { name: 'Scores and chat' })).toBeVisible();
        return;
      }
      await page.getByRole('button', { name: 'Scores and chat' }).click();
      const dialog = page.getByRole('dialog', { name: 'Scores and chat' });
      await expect(dialog).toBeVisible();
      if (size.name === 'phone') {
        await expect(dialog.getByRole('tab', { name: 'Scores' })).toHaveAttribute(
          'aria-selected',
          'true',
        );
        await dialog.getByRole('tab', { name: 'Chat' }).click();
        await expect(dialog.getByText('Chat opens at live tables.')).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });
  });
}
