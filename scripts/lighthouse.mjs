// Lighthouse (mobile) on Home and Practice against the production build:
//   npm run build && npm run lighthouse
// Targets (BUILD_PLAN.md §5, Session 11): performance ≥ 85, accessibility ≥ 95.
// Uses Playwright's Chromium (or PW_CHROMIUM_PATH) and runs Lighthouse with npx, so it is
// not a project dependency. Reports are written to lighthouse/ (git-ignored).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 4174;
const ROUTES = ['/', '/practice'];
const TARGETS = { performance: 0.85, accessibility: 0.95 };
const chrome = process.env.PW_CHROMIUM_PATH || chromium.executablePath();

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('vite preview did not start');
}

await waitForServer();
mkdirSync('lighthouse', { recursive: true });
let failed = false;
for (const route of ROUTES) {
  const name = route === '/' ? 'home' : route.slice(1);
  execFileSync(
    'npx',
    [
      '--yes',
      'lighthouse@12',
      `http://localhost:${PORT}${route}`,
      '--only-categories=performance,accessibility',
      '--output=json',
      '--output=html',
      `--output-path=lighthouse/${name}`,
      '--quiet',
      `--chrome-flags=--headless=new --no-sandbox`,
    ],
    { stdio: 'inherit', env: { ...process.env, CHROME_PATH: chrome } },
  );
  const report = JSON.parse(readFileSync(`lighthouse/${name}.report.json`, 'utf8'));
  for (const [category, min] of Object.entries(TARGETS)) {
    const score = report.categories[category].score;
    const ok = score >= min;
    failed ||= !ok;
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${route.padEnd(10)} ${category.padEnd(14)} ${Math.round(score * 100)} (target ${min * 100})`,
    );
  }
}
stop();
process.exit(failed ? 1 : 0);
