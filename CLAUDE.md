# CLAUDE.md

Guidance for Claude Code sessions working on this repository.

## Project

**Shithead** is an online, real-time multiplayer version of the card game, set in a country-pub snug by the fire. React + TypeScript + Vite front end, Zustand state, CSS Modules on design tokens, Firebase Realtime Database (Spark plan, no Cloud Functions) with anonymous auth, Firebase Hosting deployed by GitHub Actions. The build proceeds in numbered sessions described in `BUILD_PLAN.md` §5.

Before starting any work, read:

- `README.md` › **House rules** — the canonical rules specification. The engine implements exactly what is written there.
- `BUILD_PLAN.md` §2 (locked decisions) and §3 (architecture: module boundaries, card encoding, engine API, data model, security rules, sync protocol, bots, testing).
- `DESIGN_STYLE.md` and `src/styles/tokens.css` before touching anything visual.

The decisions in `BUILD_PLAN.md` §2 are **locked**. Do not change them, or work around them, without the owner's explicit instruction. If something in a session prompt conflicts with them, stop and say so.

## Module boundaries (BUILD_PLAN.md §3.1)

| Module | May import |
|---|---|
| `src/engine/` | Nothing outside `src/engine/` (tests may also import `vitest` and `fast-check`) |
| `src/bots/` | `src/engine/` only |
| `src/net/` | `src/engine/`, `firebase` |
| `src/drivers/` | `src/engine/`, `src/bots/`, `src/net/` |
| `src/state/` | all of the above |
| `src/audio/` | `src/engine/` types |
| `src/ui/` | `src/engine/` types, `src/state/` |
| `src/screens/` | everything |

- ESLint `no-restricted-imports` enforces the engine and bots rows (`eslint.config.js`). Do not loosen it.
- The engine is **pure and immutable**: no mutation of inputs, no I/O, no `Date.now()`/`Math.random()` (randomness comes from an injected `Rng`).
- No React, Firebase, DOM or Zustand in `src/engine/` or `src/bots/`.
- Load Firebase lazily from `src/net/`; Home and Practice must not pull it into their initial bundle.

## Styling

- Use **tokens only** (`src/styles/tokens.css`). Never hard-code a colour, size, duration, shadow or z-index. Components use semantic tokens (`--color-text-on-wood`), not primitives (`--oak-300`). If a token is missing, add it to `tokens.css` and document it in `DESIGN_STYLE.md`.
- Styles are **CSS Modules** co-located with components (`Button.module.css`). No CSS-in-JS, no Tailwind.
- Only use the text/background pairs verified in `DESIGN_STYLE.md` §3.2.
- Respect `prefers-reduced-motion` (§11); animate `transform` and `opacity` only.
- All copy is **British English** in the voice of `DESIGN_STYLE.md` §13; reuse its strings verbatim where they exist. The game's name is the only profanity in the interface.
- Accessibility target is WCAG 2.2 AA (§14): visible labels, 44px hit targets, `--focus-ring` on every focusable element.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (real Firebase config from `.env.local`) |
| `npm run dev:emu` | Firebase emulators + Vite in emulator mode (`.env.emulator`) |
| `npm run emu` | Firebase Auth + Realtime Database emulators only (project `demo-shithead`) |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc -b` |
| `npm test` / `npm run test:watch` | Unit and component tests (Vitest, jsdom): `src/**/*.test.{ts,tsx}` |
| `npm run test:rules` | Security-rules tests in `tests/rules/` against the emulators |
| `npm run test:integration` | Networking tests in `tests/integration/` against the emulators |
| `npm run test:e2e` | Playwright (Chromium) in `e2e/`; starts the emulators and an emulator-mode `vite build && vite preview` |
| `npm run sim` | Plays 10,000 seeded bot-only games and prints a summary (`-- --games N --seed S`) |
| `npm run check` | lint + typecheck + unit tests |
| `npm run size` | After `npm run build`: Home's initial JS (gzip) must stay under 250 KB, with no Firebase |
| `npm run lighthouse` | After `npm run build`: Lighthouse mobile on Home and Practice (perf ≥ 85, a11y ≥ 95); uses `npx lighthouse@12` and Playwright's Chromium (`PW_CHROMIUM_PATH`) |
| `npm run icons` | Regenerates `public/` icons from the hearth flame |
| `npm run format` | Prettier |

- `npm run check` **must pass before any PR**.
- Also run `npm run test:rules` when touching `database.rules.json` or `tests/rules/`, `npm run test:integration` when touching `src/net/` or `src/drivers/`, and `npm run test:e2e` when touching screens, UI or anything user-visible.

## Cloud-session notes

- Java 21 is available for the Firebase emulators. `firebase-tools` is pinned to v15 because v16 requires Java 25; do not upgrade it unless Java 25 is available here and in CI.
- The emulators download their binaries on first run (into `~/.cache/firebase/emulators`). A warning about fetching the CLI MOTD is harmless.
- Chromium is preinstalled at `/opt/pw-browsers/chromium`. If Playwright cannot find a browser (its expected build differs from the preinstalled one), run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- **Never run `playwright install`** in a cloud session.
- Playwright's webServer teardown can leave the database emulator (Java) and `vite preview` running; the next run then silently reuses a half-started emulator (sign-in fails, rooms never open) or a stale build. Before re-running e2e, stop them: `pkill -f firebase-database-emulator; pkill -f "vite preview"`.
- Live-table e2e specs share their steps (new player, open a table, deal) through `e2e/room/helpers.ts`; reuse them rather than copying. Steps that reach every other screen and state (static screens, practice rearrange/play, a finished dev table, axe checks) live in `e2e/screens/screens.ts`.
- Run Playwright with `--trace off` (the config default) unless debugging a failure.
- **Visual baselines** (`e2e/visual/*-snapshots/`) are recorded by CI's Chromium, not the cloud session's: the two builds rasterise text differently, so baselines recorded here fail in CI. After a deliberate visual change, add the label `update-visual-baselines` to the PR; `.github/workflows/visual-baselines.yml` re-records them and commits to the branch (then push a follow-up commit so CI runs). Locally, expect the visual tests to differ by a few per cent; don't commit locally recorded baselines.

## Git

- One branch and one pull request into `main` per session; do not merge your own PR.
- Never commit secrets, `.env.local`, or service-account keys (`.gitignore` covers the usual names; check `git status` before committing).
- Never edit README.md "House rules" or BUILD_PLAN.md §2 unless the owner asks.
