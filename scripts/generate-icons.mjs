// Generates the favicon, apple-touch icon and web-app-manifest icons from the hearth flame
// (src/ui/icons/icons.tsx, HearthFlameIcon) in the token colours:
//   node scripts/generate-icons.mjs
// Output in public/: favicon.svg, apple-touch-icon.png (180), icon-192.png, icon-512.png,
// icon-maskable-512.png. PNGs are rendered with Playwright's Chromium (PW_CHROMIUM_PATH if set).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const icons = readFileSync(new URL('../src/ui/icons/icons.tsx', import.meta.url), 'utf8');

/** A primitive colour from tokens.css, e.g. token('oak-950'). */
function token(name) {
  const match = tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`No token --${name}`);
  return match[1];
}

/** The HearthFlameIcon's path data, in order: outer flame, inner flame, hearth line. */
const flame = icons.slice(icons.indexOf('export function HearthFlameIcon'));
const paths = [...flame.slice(0, flame.indexOf('</IconBase>')).matchAll(/d="([^"]+)"/g)].map(
  (m) => m[1],
);
if (paths.length !== 3) throw new Error('Unexpected HearthFlameIcon shape');
const [outer, inner, hearth] = paths;

const room = token('oak-950');
const frame = token('oak-800');
const flameMid = token('ember-400');
const flameEdge = token('ember-600');
const flameCore = token('ember-200');
const brass = token('brass-400');

/**
 * The icon: the flame on an oak-950 tile. `inset` is the share of the tile left as margin
 * (maskable icons keep the artwork inside the central 80% safe zone).
 */
function svg({ inset = 0.14, rounded = true } = {}) {
  const scale = (1 - inset * 2) * (64 / 24);
  const offset = 64 * inset;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${flameMid}"/>
      <stop offset="1" stop-color="${flameEdge}"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="${room}"/>
  <rect x="2" y="2" width="60" height="60" rx="${rounded ? 12 : 0}" fill="none" stroke="${frame}" stroke-width="${rounded ? 2 : 0}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outer}" fill="url(#f)" stroke="${flameMid}" stroke-width="0.75"/>
    <path d="${inner}" fill="${flameCore}"/>
    <path d="${hearth}" fill="none" stroke="${brass}" stroke-width="1.75"/>
  </g>
</svg>
`;
}

mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
const out = (file) => new URL(`../public/${file}`, import.meta.url);
writeFileSync(out('favicon.svg'), svg());

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined,
});
const page = await browser.newPage();
async function png(file, size, options) {
  await page.setViewportSize({ width: size, height: size });
  const markup = svg(options).replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(
    `<style>html,body{margin:0;background:${room}}svg{display:block}</style>${markup}`,
  );
  writeFileSync(out(file), await page.screenshot({ omitBackground: false }));
}
// iOS rounds the corners itself and shows transparency as black: a square, full-bleed tile.
await png('apple-touch-icon.png', 180, { rounded: false });
await png('icon-192.png', 192);
await png('icon-512.png', 512);
await png('icon-maskable-512.png', 512, { inset: 0.24, rounded: false });
await browser.close();
console.log('Icons written to public/');
