import { expect, test } from '@playwright/test';
import { openScene, trigger } from './scene';

const MOTIONS = [
  'Deal',
  'Play a card',
  'Sam plays',
  'Draw a card',
  'Pick up the pile',
  'Sam picks up',
  'Burn with a 10',
  'Quartet burn',
  'Downcard: success',
  'Downcard: failure',
];

for (const reducedMotion of [false, true]) {
  test(`every motion runs and cleans up${reducedMotion ? ' (reduced motion)' : ''}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openScene(page, { reducedMotion });
    const scene = page.locator('[data-scene-stage] [aria-label="The table"]');
    const layer = scene.locator('[data-motion-layer]');

    for (const name of MOTIONS) {
      await trigger(page, name);
      // Motion is presentational: it ends, and leaves nothing behind in the motion layer.
      await expect(layer.locator('> *'), `${name}: ghosts removed`).toHaveCount(0, {
        timeout: 5000,
      });
      await expect
        .poll(
          () =>
            scene.evaluate((root) =>
              [...root.querySelectorAll('[data-motion-key]')].reduce(
                (n, el) => n + el.getAnimations().length,
                0,
              ),
            ),
          { message: `${name}: animations finish`, timeout: 5000 },
        )
        .toBe(0);
    }
    // Card identities stay unique.
    const keys = await scene.evaluate((root) =>
      [...root.querySelectorAll('[data-motion-key]')].map((el) =>
        el.getAttribute('data-motion-key'),
      ),
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(errors).toEqual([]);
  });
}

test('a burn flies the pile into the fire and flares it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page);
  const scene = page.locator('[data-scene-stage] [aria-label="The table"]');
  await expect(scene.locator('[data-hearth]')).toHaveAttribute('data-running', 'true');
  const before = await scene.getByText(/in the fire$/).textContent();

  await trigger(page, 'Burn with a 10');
  // Cards in flight sit in the motion layer and do not take clicks.
  const ghosts = scene.locator('[data-motion-layer] > *');
  await expect(ghosts.first()).toBeAttached();
  await expect(scene.locator('[data-motion-layer]')).toHaveCSS('pointer-events', 'none');

  // The flare pushes --fire-intensity above idle flicker.
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          parseFloat(document.documentElement.style.getPropertyValue('--fire-intensity')),
        ),
      {
        timeout: 3000,
        intervals: [30],
      },
    )
    .toBeGreaterThan(1.3);
  await expect(ghosts).toHaveCount(0, { timeout: 5000 });
  await expect(scene.getByRole('group', { name: 'Wastepile, empty' })).toBeVisible();
  expect(await scene.getByText(/in the fire$/).textContent()).not.toBe(before);
});

test('input is never blocked: a second motion can start mid-flight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page);
  const scene = page.locator('[data-scene-stage] [aria-label="The table"]');
  await trigger(page, 'Sam picks up');
  await trigger(page, 'Deal');
  await expect(scene.locator('[data-motion-layer] > *')).toHaveCount(0, { timeout: 5000 });
  // Dealt: 3 down, 3 up and 3 in hand for the viewer.
  await expect(
    scene.locator('[data-slot="bottom"] [data-zone="hand"] [data-motion-key]'),
  ).toHaveCount(3);
});
