import { devices, test } from '@playwright/test';
import { openStyleguide, snapshotSections } from './styleguide';

// The iPhone 13 profile defaults to WebKit; keep its viewport, scale, touch and UA in Chromium.
const { defaultBrowserType: _browser, ...iPhone13 } = devices['iPhone 13'];
void _browser;

test.use(iPhone13);

test('styleguide on iPhone 13 matches the baselines', async ({ page }) => {
  test.setTimeout(120_000);
  await openStyleguide(page);
  await snapshotSections(page);
});
