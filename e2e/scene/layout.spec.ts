import { expect, test, type Locator } from '@playwright/test';
import { choosePlayers, openScene } from './scene';

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

interface Box {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxesOf(locator: Locator, name: (i: number) => Promise<string>): Promise<Box[]> {
  const boxes: Box[] = [];
  const count = await locator.count();
  for (let i = 0; i < count; i++) {
    const box = await locator.nth(i).boundingBox();
    expect(box, `${await name(i)} has a box`).not.toBeNull();
    if (box) boxes.push({ name: await name(i), ...box });
  }
  return boxes;
}

function overlaps(a: Box, b: Box) {
  // Sub-pixel rounding is not an overlap.
  const e = 0.5;
  return (
    a.x + a.width - e > b.x &&
    b.x + b.width - e > a.x &&
    a.y + a.height - e > b.y &&
    b.y + b.height - e > a.y
  );
}

for (const viewport of VIEWPORTS) {
  test(`scene layout at ${viewport.width}×${viewport.height}: nothing overlaps or leaves the screen`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openScene(page, { reducedMotion: true });
    const scene = page.locator('[data-scene-stage] [aria-label="The table"]');

    for (const players of [2, 3, 4, 5]) {
      await choosePlayers(page, players);
      const plaques = scene.locator('[data-seat-anchor] section[aria-label$="seat"]');
      await expect(plaques).toHaveCount(players - 1);

      const seats = await boxesOf(
        plaques,
        async (i) => (await plaques.nth(i).getAttribute('aria-label')) ?? '',
      );
      const pile = await boxesOf(
        scene.getByRole('group', { name: /^Wastepile/ }),
        async () => 'wastepile',
      );
      const stock = await boxesOf(
        scene.locator('[data-motion-anchor="stock"]'),
        async () => 'stock',
      );
      const subjects = [...seats, ...pile, ...stock];
      expect(subjects).toHaveLength(players + 1);

      for (let i = 0; i < subjects.length; i++) {
        for (let j = i + 1; j < subjects.length; j++) {
          const [a, b] = [subjects[i] as Box, subjects[j] as Box];
          expect(overlaps(a, b), `${players} players: ${a.name} overlaps ${b.name}`).toBe(false);
        }
      }

      // Everything in the scene that matters is on screen.
      const others = await boxesOf(
        scene.locator(
          '[data-hearth], [data-slot="bottom"], [aria-live="polite"], p:text-matches("in the fire$")',
        ),
        async (i) => `scene item ${i}`,
      );
      const { width, height } = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      }));
      for (const box of [...subjects, ...others]) {
        const where = `${players} players: ${box.name} at ${JSON.stringify(box)}`;
        expect(box.x, where).toBeGreaterThanOrEqual(-0.5);
        expect(box.y, where).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width, where).toBeLessThanOrEqual(width + 0.5);
        expect(box.y + box.height, where).toBeLessThanOrEqual(height + 0.5);
      }
    }
  });
}
