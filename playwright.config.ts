import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const baseURL = `http://127.0.0.1:${PORT}`;
const isCI = !!process.env.CI;

// Claude Code cloud sessions ship Chromium at /opt/pw-browsers/chromium; point
// PW_CHROMIUM_PATH at it when Playwright cannot find its own browser build.
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  expect: {
    // Visual baselines (e2e/visual): tolerate sub-pixel font rasterisation differences between machines.
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL,
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: [
    {
      name: 'emulators',
      command: 'npm run emu',
      // Responds 401 under locked rules, which Playwright accepts as "up".
      url: 'http://127.0.0.1:9000/.json?ns=demo-shithead-default-rtdb',
      reuseExistingServer: !isCI,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      name: 'app',
      command: `vite build --mode emulator && vite preview --port ${PORT} --strictPort --host 127.0.0.1`,
      url: baseURL,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
