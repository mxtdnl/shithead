// The Home route's initial JavaScript, gzipped, must stay under the budget
// (BUILD_PLAN.md §5, Session 11: 250 KB, with Firebase lazy-loaded). Run after `vite build`:
//   node scripts/check-bundle.mjs
// Initial JS = the entry script in dist/index.html plus every chunk it imports statically.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 250;
const dist = new URL('../dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
const entry = html.match(/<script[^>]+src="\/([^"]+\.js)"/)?.[1];
if (!entry) throw new Error('No entry script in dist/index.html (run vite build first)');

const seen = new Set();
const queue = [entry];
while (queue.length > 0) {
  const file = queue.shift();
  if (seen.has(file)) continue;
  seen.add(file);
  const code = readFileSync(new URL(file, dist), 'utf8');
  // Static imports only: `import ... from "./x.js"` / `import "./x.js"`, not import("./x.js").
  for (const m of code.matchAll(
    /(?:^|[;}\s])import\s*(?:[^'"();]*?from\s*)?["']\.\/([^"']+\.js)["']/g,
  )) {
    queue.push(`assets/${m[1]}`);
  }
}

let total = 0;
for (const file of seen) {
  const gz = gzipSync(readFileSync(new URL(file, dist))).length;
  total += gz;
  console.log(`${(gz / 1024).toFixed(1).padStart(7)} KB  ${file}`);
}
const kb = total / 1024;
const firebase = [...seen].some((f) =>
  /firebaseio|identitytoolkit/.test(readFileSync(new URL(f, dist), 'utf8')),
);
console.log(`${kb.toFixed(1).padStart(7)} KB  initial JS for Home (gzip), budget ${BUDGET_KB} KB`);
if (firebase) {
  console.error('Firebase is in the initial bundle: it must be lazy-loaded.');
  process.exit(1);
}
if (kb > BUDGET_KB) {
  console.error(`Over budget by ${(kb - BUDGET_KB).toFixed(1)} KB.`);
  process.exit(1);
}
