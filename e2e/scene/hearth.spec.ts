import { expect, test } from '@playwright/test';
import { openScene } from './scene';

declare global {
  interface Window {
    __rafCalls: number;
  }
}

test.use({ viewport: { width: 1440, height: 900 } });

test('the fire stops requesting frames while the page is hidden, and resumes', async ({ page }) => {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__rafCalls = 0;
    window.requestAnimationFrame = (cb) => {
      window.__rafCalls++;
      return raf(cb);
    };
  });
  await openScene(page);
  const hearth = page.locator('[data-scene-stage] [data-hearth]');
  await expect(hearth).toHaveAttribute('data-running', 'true');
  await expect(page.locator('[data-scene-stage] canvas')).toBeVisible();

  const calls = () => page.evaluate(() => window.__rafCalls);
  const before = await calls();
  await page.waitForTimeout(300);
  expect(await calls()).toBeGreaterThan(before);

  const setVisibility = (state: 'hidden' | 'visible') =>
    page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);

  await setVisibility('hidden');
  await expect(hearth).toHaveAttribute('data-running', 'false');
  const paused = await calls();
  await page.waitForTimeout(600);
  expect(await calls(), 'requestAnimationFrame is not called while hidden').toBe(paused);

  await setVisibility('visible');
  await expect(hearth).toHaveAttribute('data-running', 'true');
  await page.waitForTimeout(200);
  expect(await calls()).toBeGreaterThan(paused);
});

test('the fire sets --fire-intensity every frame, within flicker of 1', async ({ page }) => {
  await openScene(page);
  await expect(page.locator('[data-scene-stage] [data-hearth]')).toHaveAttribute(
    'data-running',
    'true',
  );
  const samples = await page.evaluate(async () => {
    const out: number[] = [];
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 100));
      out.push(parseFloat(document.documentElement.style.getPropertyValue('--fire-intensity')));
    }
    return out;
  });
  for (const v of samples) {
    expect(v).toBeGreaterThanOrEqual(0.94 - 1e-3);
    expect(v).toBeLessThanOrEqual(1.06 + 1e-3);
  }
});

test('performance: the fire averages under 4 ms of script per frame over 3 s', async ({ page }) => {
  await openScene(page, { query: '?hearthPerf' });
  await expect(page.locator('[data-scene-stage] [data-hearth]')).toHaveAttribute(
    'data-running',
    'true',
  );
  await page.evaluate(() => performance.clearMeasures('hearth-frame'));
  await page.waitForTimeout(3000);
  const { frames, average } = await page.evaluate(() => {
    const entries = performance.getEntriesByName('hearth-frame', 'measure');
    const total = entries.reduce((sum, e) => sum + e.duration, 0);
    return { frames: entries.length, average: entries.length ? total / entries.length : Infinity };
  });
  console.log(`hearth: ${frames} frames in 3 s, ${average.toFixed(2)} ms average script time`);
  // 30 fps cap: about 90 frames; allow for a slow runner.
  expect(frames).toBeGreaterThan(30);
  expect(frames).toBeLessThanOrEqual(95);
  expect(average).toBeLessThan(4);
});
