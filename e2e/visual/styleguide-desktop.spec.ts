import { test } from '@playwright/test';
import { openStyleguide, snapshotSections } from './styleguide';

test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

test('styleguide at 1440×900 matches the baselines', async ({ page }) => {
  test.setTimeout(120_000);
  await openStyleguide(page);
  await snapshotSections(page);
});
