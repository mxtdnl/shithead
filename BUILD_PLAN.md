# Build Plan

How Shithead gets built: the locked decisions, the shared architecture specification, and one Claude Code prompt per build session.

---

## 1. How to use this plan

1. Complete the Firebase and GitHub setup (provided separately in chat; summarised in [README.md › Deployment](README.md#deployment)). Sessions 1–7 do not need Firebase; preview deploys start working as soon as the setup is done.
2. Make sure `main` exists and is the repository's default branch.
3. For each session, in order:
   1. Start a new Claude Code session (web or app) on `mxtdnl/shithead`, based on `main`.
   2. Paste the session's prompt exactly.
   3. When the session opens its pull request, review the description, the CI result and (once set up) the preview URL posted on the PR.
   4. Merge the PR into `main`, then start the next session.
4. If a session runs out of room or stops early, start a new session with the **continuation prompt** (§6).

Every prompt assumes the session can read `CLAUDE.md` (created in Session 1), `README.md`, `DESIGN_STYLE.md`, `src/styles/tokens.css` and this file.

---

## 2. Locked decisions

These were agreed before planning. Sessions must not change them without the owner's instruction.

| Topic | Decision |
|---|---|
| Rules | [README.md › House rules](README.md#house-rules) is canonical |
| Players | 2–5 per game, one 52-card pack |
| Seven | Next card must be **7 or lower** (a 7 may follow a 7); 2, 3 and 10 still playable |
| Pickup | Picking up ends the turn |
| Upcards | Sets of equal-rank upcards allowed; hand and upcards may never be combined in one play |
| Quartets | Four **consecutive** same-rank cards on top burn; a 3 between them breaks the run |
| First player | Game 1 random; rematches: most cards left (ties random) |
| Game end | Stops at the first player out; most cards left = "Shithead" for that round |
| Architecture | Client-side logic, **fully shared state** (all clients can read all cards), Firebase **Spark** (free) plan, no Cloud Functions |
| Database | Firebase Realtime Database, `europe-west1` |
| Auth | Anonymous + display name |
| Lobby | Private 4-letter room codes and links only |
| Bots | Simple rule-following bots; also used for solo practice and disconnect takeover |
| Disconnects | Seat waits 60 s, then a bot plays it until the player returns |
| Extras | In-game chat, synthesised sound + ambience, room scoreboard. **No** turn timer |
| Stack | React + TypeScript + Vite; Zustand; CSS Modules on tokens |
| Assets | Everything generated in code (SVG, CSS, canvas, Web Audio); fonts via Fontsource |
| Devices | Desktop + tablet + phone, responsive |
| Deploy | Firebase Hosting via GitHub Actions: PR previews, live on merge to `main` |
| Workflow | Claude Code cloud sessions; one branch + PR per session |
| Name | "Shithead" |
| Licence | All rights reserved, © 2026 mxtdnl |

---

## 3. Architecture specification

### 3.1 Module boundaries

| Module | Responsibility | May import |
|---|---|---|
| `src/engine/` | Rules, state transitions, serialisation, move descriptions | Nothing outside `src/engine/` |
| `src/bots/` | Bot decisions | `src/engine/` only |
| `src/net/` | Firebase: init, auth, rooms, seats, presence, game sync, chat, results | `src/engine/`, `firebase` |
| `src/drivers/` | `GameDriver` implementations: `LocalDriver`, `FirebaseDriver`, `BotRunner` | `src/engine/`, `src/bots/`, `src/net/` |
| `src/state/` | Zustand stores (game view, selection, settings, room) | all of the above |
| `src/audio/` | Web Audio synthesis and event mapping | `src/engine/` types |
| `src/ui/` | Design-system components, cards, hearth, icons, motion | `src/engine/` types, `src/state/` |
| `src/screens/` | Home, Name, Lobby, Table, Practice, Rules, Styleguide, NotFound | everything |

ESLint `no-restricted-imports` enforces the first two rows.

### 3.2 Card encoding

- A card is a 2-character string: rank `2 3 4 5 6 7 8 9 T J Q K A` + suit `C D H S`. Examples: `TH` = 10♥, `AS` = A♠, `7C` = 7♣.
- Rank values: `2`=2 … `9`=9, `T`=10, `J`=11, `Q`=12, `K`=13, `A`=14.
- A list of cards in the database is one concatenated string (`"AS7C2D"`; `""` when empty). This avoids Realtime Database dropping empty arrays and converting objects to arrays.
- Downcards keep 3 fixed slots; an empty slot is `--` (`"AS--7C"`).

### 3.3 Engine API (TypeScript, pure)

```ts
type Rank = '2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'T'|'J'|'Q'|'K'|'A';
type Suit = 'C'|'D'|'H'|'S';
type Card = `${Rank}${Suit}`;
type SeatId = 's0'|'s1'|'s2'|'s3'|'s4';

interface PlayerState {
  hand: Card[];
  up: Card[];
  down: (Card | null)[];   // always length 3; null = played
  ready: boolean;          // rearrange phase only
}

type Phase = 'rearrange' | 'play' | 'finished';

interface GameState {
  version: number;                 // +1 on every accepted move
  phase: Phase;
  order: SeatId[];                 // clockwise turn order
  turn: SeatId;                    // whose turn (meaningful in 'play')
  firstSeat: SeatId;
  stock: Card[];                   // index 0 = top
  pile: Card[];                    // last element = top
  burnedCount: number;
  players: Record<SeatId, PlayerState>;
  last: LastAction | null;         // for animation, sound and announcements
  winner: SeatId | null;
}

type Move =
  | { type: 'swap'; seat: SeatId; handCard: Card; upCard: Card }
  | { type: 'ready'; seat: SeatId }
  | { type: 'play'; seat: SeatId; cards: Card[] }   // from hand or upcards
  | { type: 'playDown'; seat: SeatId; slot: 0|1|2 }
  | { type: 'pickup'; seat: SeatId };

type LastAction =
  | { type: 'play'; seat: SeatId; cards: Card[]; source: 'hand'|'up'|'down'; burned: 'ten'|'quartet'|null; drew: number }
  | { type: 'failedDown'; seat: SeatId; card: Card; pickedUp: number }
  | { type: 'pickup'; seat: SeatId; pickedUp: number }
  | { type: 'swap'; seat: SeatId }
  | { type: 'ready'; seat: SeatId }
  | { type: 'start'; firstSeat: SeatId };

type RuleErrorCode =
  | 'WRONG_PHASE' | 'NOT_YOUR_TURN' | 'CARD_NOT_IN_SOURCE' | 'WRONG_SOURCE'
  | 'MIXED_RANKS' | 'EMPTY_PLAY' | 'ILLEGAL_RANK' | 'EMPTY_PILE_PICKUP'
  | 'SLOT_EMPTY' | 'ALREADY_READY' | 'UNKNOWN_SEAT';

type Result<T> = { ok: true; value: T } | { ok: false; error: { code: RuleErrorCode; message: string } };

// Core functions
createGame(opts: {
  order: SeatId[]; firstSeat: SeatId; rng: Rng;
  botSeats?: SeatId[];
  botRearrange?: (p: PlayerState) => PlayerState;   // supplied by src/bots; keeps the engine free of bot imports
}): GameState
applyMove(state: GameState, move: Move): Result<GameState>
legalMoves(state: GameState, seat: SeatId): Move[]
currentSource(state: GameState, seat: SeatId): 'hand' | 'up' | 'down' | 'none'
effectiveTop(pile: Card[]): Card | null
pileRequirement(pile: Card[]): { kind: 'any' | 'beat' | 'sevenOrLower'; rank?: Rank; hiddenByThree: boolean }
cardCounts(state: GameState): Record<SeatId, number>
shitheads(state: GameState): SeatId[]          // most cards at game end; all ties
chooseFirstSeat(opts: { order: SeatId[]; previousShitheads: SeatId[] | null; rng: Rng }): SeatId
describeAction(last: LastAction, names: Record<SeatId, string>): string   // British English, for live region
toDb(state: GameState): DbGame
fromDb(db: unknown): GameState                 // tolerant of missing/empty fields
createRng(seed: number): Rng                   // deterministic (mulberry32) for tests and e2e
cryptoRng(): Rng                               // crypto.getRandomValues for real games
```

`createGame` deals per the rules; for each bot seat it applies `botRearrange` and marks the seat `ready: true`.

### 3.4 Realtime Database data model

All objects keyed by seat use `s0`…`s4` and results use `g1`, `g2`… — never bare numbers, which Realtime Database may turn into arrays.

```
/rooms/{code}                               code: 4 letters from ABCDEFGHJKLMNPQRSTUVWXYZ (no I, O)
  meta/
    hostUid: string
    createdAt: number (server timestamp)
    status: "lobby" | "playing" | "finished"
    gameNumber: number                      0 until the first game starts
  seats/{s0..s4}/
    kind: "human" | "bot"
    uid: string                             humans only
    name: string                            1–20 chars
    joinedAt: number (server timestamp)
    controller: "self" | "bot"              humans: "bot" during takeover or after leaving
    left: boolean                           true after an explicit Leave during a game
  members/{uid}/
    seat: "s0".."s4"
    name: string
    joinedAt: number
  presence/{uid}/
    online: boolean
    lastChanged: number (server timestamp)
  game/                                     DbGame = toDb(GameState) + metadata
    version: number
    updatedBy: string (uid)
    updatedAt: number (server timestamp)
    phase, order ("s0,s1,s3"), turn, firstSeat, stock, pile, burnedCount, winner ("" if none)
    players/{s0..s4}/ hand, up, down, ready
    last: JSON string of LastAction, or ""
  results/{g1, g2, …}/
    endedAt: number
    winner: { seat, name, uid? }
    shitheads: { s1: "Alex", … }
    counts: { s0: 0, s1: 14, … }
    players: { s0: { name, kind, uid? }, … }
  chat/{pushId}/
    uid: string
    name: string
    text: string (1–200 chars)
    ts: number (server timestamp)
```

Estimated size: under 10 KB per room plus chat. Spark's 1 GB allows tens of thousands of rooms.

### 3.5 Security rules (target access matrix)

Rules live in `database.rules.json`, written and tested in Session 8. Everything not listed is denied.

| Path | Read | Write | Validate |
|---|---|---|---|
| `rooms/$code` | — | Host may delete the whole room (new value null) | `$code` matches `^[A-HJ-NP-Z]{4}$` |
| `meta` | Any signed-in user | Create: no existing meta and `hostUid == auth.uid`. Update: members | Required fields, types, `status` enum, no extra fields |
| `seats/$seat` | Any signed-in user | (a) Claim an empty seat for yourself while status is `lobby` or `finished`; (b) update or vacate your own seat; (c) host adds/removes bot seats; (d) any member sets `controller` (takeover / reclaim); (e) host vacates a seat marked `left: true` | `$seat` matches `^s[0-4]$`; `kind` enum; `name` 1–20 chars; humans have `uid` |
| `members/$uid` | Members | `$uid == auth.uid` only | `seat` refers to a seat whose `uid == auth.uid` in the new data |
| `presence/$uid` | Members | `$uid == auth.uid` only | `online` boolean, `lastChanged` number |
| `game` | Members | Members; `updatedBy == auth.uid`; and either `version == old version + 1`, or the host writes `version == 1` when no game exists or the existing game's phase is `finished` (rematch) | Required fields present |
| `results/$g` | Members | Members, write-once (`!data.exists()`) | `$g` matches `^g[0-9]+$` |
| `chat/$id` | Members | Members, create-only, `uid == auth.uid`, `ts == now` | `text` string 1–200 chars; no extra fields |

"Member" means `root.child('rooms/' + $code + '/members/' + auth.uid).exists()`. For multi-location writes that create membership in the same update (room creation, joining), check `newData` paths rather than `root`.

Gotchas the implementation must respect:
- `.read`/`.write` cascade downward and cannot be revoked by a child rule; never grant at `rooms/$code` except the delete-only rule.
- Seat claiming is done with a transaction on `seats` so two players cannot take the same seat.
- The shared-state design means rules cannot stop a member reading hidden cards or writing an illegal game state; they stop outsiders, enforce move ordering and protect identity fields. This is accepted (§2).

### 3.6 Sync protocol

**Moves.** `FirebaseDriver.submit(move)` runs a Realtime Database transaction on `rooms/{code}/game`:
1. If the current value is `null` (local cache not yet loaded), return it unchanged so the SDK retries with the server value.
2. `fromDb` → `applyMove`. If the move is illegal against this (possibly newer) state, abort and report `STALE_OR_ILLEGAL`.
3. Return `toDb(next)` with `version + 1`, `updatedBy`, `updatedAt: serverTimestamp()`.

All clients subscribe to `game` and render whatever arrives; the UI never mutates game state locally (optimistic selection only).

**Referee.** Exactly one client performs duties no player owns: running bot seats, applying disconnect takeovers, and writing `results` at game end. The referee is the online human (presence `online: true`) with the earliest `joinedAt`. Every client computes this the same way. Because every write is a versioned transaction, a brief disagreement between two clients about who is referee cannot corrupt state: one write wins, the other aborts.

**Host.** `meta/hostUid` controls lobby actions (add/remove bots, start, rematch). If the host is offline for 60 s, the referee sets `hostUid` to itself.

**Presence.** On connect (`.info/connected` true): register `onDisconnect().update({ online: false, lastChanged: serverTimestamp() })`, then write `online: true`. Server time comes from `.info/serverTimeOffset`.

**Disconnect takeover.** If a human seat's presence has been offline for ≥ 60 s (`TAKEOVER_MS`, configurable for tests), the referee sets that seat's `controller` to `"bot"`. The game waits for a disconnected player whose turn it is until then. When the player reconnects, their client sets `controller` back to `"self"` (a "back at the table" toast). An explicit **Leave** during a game sets `left: true` and `controller: "bot"` immediately; the bot finishes the game for them.

**Rejoin.** The anonymous uid persists in the browser, so reloading `/room/{code}` finds the member record and seat and resumes.

**Joining.** Only in `lobby` or `finished` status. A full table (5 seats) or a game in progress shows a friendly refusal.

**Game end.** The move that empties a player's cards sets `phase: 'finished'` and `winner`. The referee then writes `results/g{n}` (write-once) and sets `meta/status: 'finished'`.

**Rematch.** Host presses **Rematch**: increments `gameNumber`, picks the first seat with `chooseFirstSeat` using the previous result's shitheads (ignoring seats that have since left), creates a new game, sets `status: 'playing'`. Seats with `left: true` are removed before dealing.

**Scoreboard.** Derived on the client from `results`: per player (uid for humans, seat name for bots) — wins, times Shithead, games played.

### 3.7 Bots (`src/bots/simpleBot.ts`)

- **Rearrange:** from hand + upcards, place the three highest-priority cards face up. Priority: 10, 2, 3, A, K, Q, J, 9, 8, 7, 6, 5, 4.
- **Play** (from `legalMoves`):
  1. If a play completes a quartet on the pile, make it (burn and play again).
  2. Otherwise play all cards of the lowest legal non-special rank (special = 2, 3, 10).
  3. If only specials are legal: prefer 3, then 2, then 10 — except play a 10 first if the pile has 6 or more cards.
  4. If nothing is legal, pick up.
  5. Downcards: a random slot.
  6. With probability 0.1, choose a random legal move instead (prevents deterministic loops).
- **Timing:** bots "think" for 700–1200 ms (random) in real games; 0 ms in tests.
- Bots never read other players' cards (the strategy only receives the pile, its own cards and public counts), even though the shared state would allow it.

### 3.8 Testing strategy

| Layer | Tool | Where | Runs in |
|---|---|---|---|
| Engine and bots | Vitest + fast-check | `src/**/*.test.ts` | `npm test` |
| Components | Vitest + Testing Library (jsdom) | `src/**/*.test.tsx` | `npm test` |
| Security rules | Vitest + `@firebase/rules-unit-testing` | `tests/rules/` | `npm run test:rules` (emulator) |
| Net integration | Vitest against emulators | `tests/integration/` | `npm run test:integration` (emulator) |
| End-to-end | Playwright (Chromium) | `e2e/` | `npm run test:e2e` (emulator + preview build) |
| Visual | Playwright screenshots of `/styleguide` and screens | `e2e/visual/` | `npm run test:e2e` |
| Accessibility | `@axe-core/playwright` | `e2e/a11y/` | `npm run test:e2e` |

`npm run check` = lint + typecheck + unit tests, and must pass before every PR. End-to-end tests use the emulators with project `demo-shithead`; in emulator mode only, a `?seed=` query parameter makes dealing deterministic.

---

## 4. Session overview

| # | Session | Main output | Needs Firebase project? |
|---|---|---|---|
| 1 | Scaffold, tooling, CI/CD | Vite/React/TS app, test stack, CLAUDE.md, workflows | No (deploy jobs skip until configured) |
| 2 | Engine I — core play | Deck, deal, rearrange, legality, burns, draw, pickup | No |
| 3 | Engine II — endgame and serialisation | Upcards, downcards, win, first seat, `toDb`/`fromDb`, property tests | No |
| 4 | Cards and components | SVG cards, design-system components, `/styleguide` | No |
| 5 | Hearth, table scene, motion | Canvas fire, table, seats layout, animation layer | No |
| 6 | Playable table (local) | Table screen on `LocalDriver`, interaction, keyboard, announcements | No |
| 7 | Bots and practice mode | Bot strategy, simulation tests, Practice vs bots | No |
| 8 | Firebase foundations | Auth, names, rooms, seats, lobby, presence, security rules + tests | No (emulator) |
| 9 | Live multiplayer | `FirebaseDriver`, referee, takeover, rejoin, rematch, scoreboard | No (emulator); live play needs it |
| 10 | Chat, sound and settings | Chat panel, Web Audio engine, ambience, settings | No |
| 11 | Hardening and launch | a11y audit, responsive QA, perf, error states, rules screen, docs | Yes, for final live check |
| 12 | Custom rules I — engine | `RuleSet`, `HOUSE_RULES`, rule-aware legality, burns and quartets; §2 amended | No |
| 13 | Custom rules II — bots and simulation | Rule-aware bots, random-rules simulation, validation | No |
| 14 | Custom rules III — rules panel and Practice | RulesPanel, rule-aware card icons, pile status and Rules screen | No |
| 15 | Custom rules IV — live tables | Room rules, security rules, lobby panel, results tagging | No (emulator) |

---

## 5. Sessions

### Session 1 — Scaffold, tooling and CI/CD

**Before you start:** `main` exists and contains this plan.

**Prompt:**

````text
You are starting the build of "Shithead", an online multiplayer card game. Read README.md, BUILD_PLAN.md (all of it), DESIGN_STYLE.md and src/styles/tokens.css before doing anything. BUILD_PLAN.md §2 lists locked decisions: do not change them. This is Session 1 of BUILD_PLAN.md §5.

Goal: a scaffolded, tested, deployable empty app, plus project conventions for future sessions.

Do the following:

1. Scaffold a Vite + React + TypeScript app at the repository root without deleting or rewriting the existing docs or src/styles/tokens.css. Use the latest stable versions. Node 22+ (add .nvmrc with 22 and "engines": { "node": ">=22" }).
   - Dependencies: react, react-dom, react-router, zustand, firebase, lucide-react, @fontsource-variable/fraunces, @fontsource-variable/source-sans-3, @fontsource/caveat.
   - Dev dependencies: typescript, vite, @vitejs/plugin-react, vitest, jsdom, @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, fast-check, @playwright/test, @axe-core/playwright, @firebase/rules-unit-testing, firebase-tools, concurrently, eslint (flat config), typescript-eslint, eslint-plugin-react-hooks, eslint-plugin-jsx-a11y, prettier.
   - tsconfig: strict, noUncheckedIndexedAccess, noImplicitOverride.
2. Create the folder structure from README.md "Repository layout" with a short index.ts or .gitkeep where empty. Add ESLint no-restricted-imports so src/engine imports nothing outside src/engine, and src/bots imports only src/engine (BUILD_PLAN.md §3.1).
3. Styles: src/main.tsx imports, in order, "@fontsource-variable/fraunces/full.css", "@fontsource-variable/source-sans-3", "@fontsource/caveat/400.css", "@fontsource/caveat/700.css", "./styles/tokens.css", "./styles/global.css". Write global.css: modern reset, body background var(--color-room), text var(--color-text-on-wood), font var(--font-ui), base sizes from tokens, :focus-visible using var(--focus-ring), prefers-reduced-motion handling. No hard-coded colours anywhere.
4. Routing with react-router: "/" Home, "/practice", "/room/:code", "/rules", "/styleguide", and a NotFound route. Each a placeholder screen except Home, which shows the "Shithead" wordmark on a simple hanging pub-sign board per DESIGN_STYLE.md §4 (Fraunces 900, WONK preset, brass gradient text) with placeholder buttons "Start a table", "Join a table", "Practice". Use CSS Modules.
5. Firebase project files (no real project yet):
   - .firebaserc with default project "demo-shithead".
   - firebase.json: hosting (public "dist", SPA rewrite to /index.html, long-cache headers for /assets/**, no-cache for index.html), database rules file "database.rules.json", emulators auth 9099 and database 9000, UI disabled, singleProjectMode true.
   - database.rules.json: fully locked ({".read": false, ".write": false} at root) for now.
   - .env.example listing VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_DATABASE_URL, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID, VITE_USE_EMULATORS=true. Make sure .env.local and *.json service-account keys are git-ignored.
6. npm scripts: dev, build, preview, lint, typecheck, test (vitest run --passWithNoTests), test:watch, emu (firebase emulators:start --only auth,database --project demo-shithead), dev:emu (concurrently emu + dev with VITE_USE_EMULATORS=true), test:rules and test:integration (each: firebase emulators:exec --only auth,database --project demo-shithead "vitest run --passWithNoTests --config <its own vitest config>"), test:e2e (playwright test), check (lint && typecheck && test), format.
7. Playwright: Chromium only; webServer runs the emulators plus "vite build && vite preview" on a fixed port; baseURL set; trace off by default. Support an optional executablePath from env PW_CHROMIUM_PATH (Claude Code cloud sessions have Chromium preinstalled at /opt/pw-browsers/chromium; do not run "playwright install" in a cloud session). Add one smoke test: Home shows the wordmark and three buttons, and has no serious axe violations.
8. GitHub Actions (.github/workflows):
   - ci.yml: on pull_request and push to main. Node 22 with npm cache, Java 21 (temurin), npm ci, lint, typecheck, unit tests, rules tests, integration tests, build, "npx playwright install --with-deps chromium", e2e. Concurrency group cancels superseded runs. Upload the Playwright report on failure.
   - preview.yml: on pull_request (opened, synchronize, reopened), only when the PR comes from this repository and vars.FIREBASE_PROJECT_ID is not empty. Build with the five VITE_FIREBASE_* values from repository variables (VITE_USE_EMULATORS=false), then deploy with FirebaseExtended/action-hosting-deploy@v0 (repoToken GITHUB_TOKEN, firebaseServiceAccount secrets.FIREBASE_SERVICE_ACCOUNT, projectId vars.FIREBASE_PROJECT_ID, expires 7d). Permissions: contents read, pull-requests write, checks write.
   - deploy.yml: on push to main, only when vars.FIREBASE_PROJECT_ID is not empty. Build as above, authenticate with google-github-actions/auth@v2 using credentials_json secrets.FIREBASE_SERVICE_ACCOUNT, then "npx firebase deploy --only hosting,database --project ${{ vars.FIREBASE_PROJECT_ID }} --non-interactive". Concurrency group so only one deploy runs at a time.
9. Create CLAUDE.md for future sessions containing:
   - Project summary; read README.md "House rules", BUILD_PLAN.md §2–3 and DESIGN_STYLE.md before work; §2 decisions are locked.
   - Module boundaries (BUILD_PLAN.md §3.1); engine is pure and immutable; no React or Firebase in engine/bots.
   - Styling rules: tokens only, CSS Modules, British English copy from DESIGN_STYLE.md §13.
   - Commands, and that "npm run check" must pass before any PR; run rules/integration/e2e when touching those areas.
   - Cloud-session notes: Java 21 is available; the emulators download their binaries on first run; Chromium is at /opt/pw-browsers/chromium (set PW_CHROMIUM_PATH if Playwright cannot find a browser); never run "playwright install" in a cloud session; Playwright --trace off unless debugging.
   - Git: one branch and one PR into main per session; never commit secrets, .env.local or service-account keys; never edit README "House rules" or BUILD_PLAN §2 unless the owner asks.
10. Update README.md "Getting started" only if a command differs from what you built.

Done when: npm run check, npm run build, npm run test:rules, npm run test:integration and npm run test:e2e all pass locally; the workflows are valid YAML and reference only the secret and variables named in README.md "Deployment".

Finish: commit in logical steps, push, and open a pull request into main titled "Session 1: scaffold, tooling and CI/CD". In the description list what was built, the commands you ran with their results, and anything deferred. Do not merge.
````

**Check yourself:** CI is green on the PR. If Firebase/GitHub setup is complete, a preview URL is posted on the PR and shows the pub-sign wordmark.

---

### Session 2 — Engine I: core play

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules" (canonical), and BUILD_PLAN.md §2, §3.2 and §3.3. This is Session 2 of BUILD_PLAN.md §5: the first half of the pure rules engine in src/engine/. No UI, no Firebase.

Implement, with the exact types and function names from BUILD_PLAN.md §3.3:

1. cards.ts — Rank, Suit, Card, SeatId types; rank order and values (T=10, J=11, Q=12, K=13, A=14); fullDeck(); parse/format helpers; isSpecial(rank) for 2, 3, 10; human names ("Nine of hearts", "Ten of spades") for accessibility.
2. rng.ts — Rng interface; createRng(seed) using mulberry32; cryptoRng() using crypto.getRandomValues; Fisher–Yates shuffle(cards, rng).
3. types.ts — GameState, PlayerState, Move, LastAction, RuleErrorCode, Result as specified.
4. createGame — deal per README "Deal": 3 downcards, 3 upcards, 3 hand cards to each seat in order, remainder to stock; phase 'rearrange'; version 1; optional botSeats with an optional rearrange callback that returns the bot's chosen upcards (keep the engine free of bot imports).
5. Rearrange phase — 'swap' (exchange one hand card with one upcard, any number of times, only before that seat is ready) and 'ready'. When every seat is ready: phase 'play', turn = firstSeat, last = { type: 'start' }.
6. rules.ts — effectiveTop(pile) (topmost non-3), pileRequirement(pile) returning kind 'any' | 'beat' | 'sevenOrLower', the rank, and hiddenByThree; isLegalRank(rank, pile) exactly per README "A legal play" (7 rule is 7 OR LOWER); isQuartetOnTop(pile) — four consecutive same-rank cards at the top, a 3 in between breaks the run, four 3s count.
7. applyMove for 'play' from the HAND source and for 'pickup', following README "Resolving a play, in order": place cards, burn check (10 in the play, or quartet on top) → pile cleared and burnedCount increased, draw up to 3 from stock, win check placeholder (full win handling arrives in Session 3 but a player with no cards anywhere must already end the game with phase 'finished' and winner set), then same player again after a burn, otherwise next seat in order. Pickup: only with a non-empty pile, moves the whole pile to hand, ends the turn. Return typed errors (NOT_YOUR_TURN, WRONG_PHASE, CARD_NOT_IN_SOURCE, MIXED_RANKS, EMPTY_PLAY, ILLEGAL_RANK, EMPTY_PILE_PICKUP, ALREADY_READY, UNKNOWN_SEAT). Never mutate the input state. Set state.last for every accepted move; increment version.

Tests (Vitest, table-driven where possible), at minimum:
- Legality matrix: every rank against: empty pile, a 2, each of 4–A, a 7, a 3 alone, 3s over a 9, 3 over a 7.
- 7 on 7 legal; 8 on 7 illegal; 10, 2 and 3 on 7 legal; 7 rule survives a 3 on top.
- 10 burns from any pile including empty; same player plays again; burnedCount correct.
- Quartet in a single play; quartet built over several turns by different players; 8,8,3,8 + 8 does not burn; four 3s burn; four 7s burn.
- Draw to three; draw when stock has fewer cards than needed; no draw when hand already has 3+.
- Pickup ends the turn and moves the whole pile; pickup on empty pile rejected.
- Turn order wraps around for 2–5 seats.
- Deal: 52 cards conserved, no duplicates, correct counts for 2–5 players; seeded rng reproducible.
- Input state is never mutated (deep-freeze inputs in tests).

Done when: npm run check passes and engine line coverage is at least 95% (add @vitest/coverage-v8 and a coverage script if missing).

Finish: commit, push, open a PR into main titled "Session 2: engine I — core play" listing rules covered and any rule ambiguity you found (do not resolve ambiguities by guessing: list them in the PR). Do not merge.
````

**Check yourself:** read the test names in the PR — they should read like the House rules.

---

### Session 3 — Engine II: endgame and serialisation

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules", BUILD_PLAN.md §2, §3.2–§3.4. This is Session 3 of BUILD_PLAN.md §5: complete the engine in src/engine/.

Implement:

1. currentSource(state, seat): 'hand' if the hand is non-empty; else 'up' if the stock is empty and upcards remain; else 'down' if any downcard remains; else 'none'. (A hand can only be empty while the stock has cards if the game is broken: assert.)
2. 'play' from upcards: one or more upcards of the same rank; reject hand+upcard combinations (WRONG_SOURCE); reject upcard plays while hand cards remain.
3. 'playDown' (slot 0–2): only when the source is 'down'; reveal the card; if legal it resolves exactly like any play (burns, play again after a burn); if illegal, place it on the pile, the player picks up the whole pile including it, the turn ends, last = { type: 'failedDown', … }. Reject an empty slot (SLOT_EMPTY).
4. Win: after a play, a player with no hand, up or down cards wins: phase 'finished', winner set, no further moves accepted (WRONG_PHASE).
5. cardCounts(state), shitheads(state) (most cards at game end; all ties), chooseFirstSeat({ order, previousShitheads, rng }) per README "Who goes first" (null or no surviving shitheads → random; one → that seat; several → random among them).
6. legalMoves(state, seat): every legal move for that seat — each subset size 1..n of each legal rank from the current source, each non-empty down slot, pickup when the pile is non-empty; rearrange-phase swaps/ready. Deterministic order.
7. describeAction(last, names): British English sentences for the live region and toasts, matching DESIGN_STYLE.md §13 tone: "Sam played two nines", "Sam played a ten — into the fire!", "Four of a kind — into the fire!", "Alex picked up 7 cards", "Jo turned the four of clubs. Pick up!", "Sam wins!".
8. Serialisation: toDb(state) and fromDb(value) using BUILD_PLAN.md §3.2 and §3.4 exactly (concatenated 2-char card strings, "--" empty down slots, s0–s4 keys, order as comma-separated string, last as JSON string or "", winner "" when none). fromDb must tolerate Realtime Database quirks: missing keys for empty strings/objects, numeric-keyed objects returned as arrays.

Tests:
- Upcard sets; hand+upcard rejection; upcards blocked while hand non-empty; after picking up in the upcard phase the hand must be played first.
- Downcard success, success with 10 (play again with another downcard), failure (card included in pickup, turn ends), then hand must be emptied before the next downcard.
- Win via hand, via upcards, via a final downcard, via a final 10.
- shitheads ties; chooseFirstSeat cases.
- legalMoves never returns an illegal move and always returns at least one move for the seat whose turn it is during 'play' (property test).
- Property tests with fast-check: from random seeds and random legal move sequences (2–5 players), invariants hold after every move — 52 cards conserved across stock, pile, all players and burnedCount; no duplicates; turn is a seat in order; version strictly increases; toDb/fromDb round-trips exactly. Also round-trip a toDb value through a simulation of RTDB (drop empty strings and convert {"0":…,"1":…} objects to arrays) and assert fromDb still restores the state.

Done when: npm run check passes; engine coverage at least 95%.

Finish: commit, push, open a PR into main titled "Session 3: engine II — endgame and serialisation". Do not merge.
````

---

### Session 4 — Cards and design-system components

**Prompt:**

````text
Read CLAUDE.md, DESIGN_STYLE.md (all), src/styles/tokens.css, and BUILD_PLAN.md §2 and §3.1. This is Session 4 of BUILD_PLAN.md §5: build the visual building blocks in src/ui/ and the /styleguide screen. Every value comes from tokens; add tokens (and document them in DESIGN_STYLE.md) if something is missing.

Build:

1. Cards (src/ui/cards/), all SVG, per DESIGN_STYLE.md §8:
   - Suit paths (not font glyphs) for ♠ ♥ ♦ ♣ on a shared viewBox.
   - <CardFace card size /> for all 52 cards: corner indices in Fraunces 700 with the crisp preset, standard pip layouts for 2–10, framed court cards J/Q/K with tankard/rose/crown emblems, aces with a large pip (A♠ ornamented), power-mark glyphs for 2, 3, 7, 10.
   - <CardBack /> per §8.2.
   - <Card /> wrapper: button semantics when interactive, aria-label from the engine's human card names plus state ("Nine of hearts, playable"), states resting/hover/playable/unplayable/selected/face-down per §8.4, sizes hand/pile/table/opponent from tokens, radius from --card-radius-ratio.
2. Icons (src/ui/icons/): tankard, rose, crown, hearth flame, power marks, on a 24px grid. Everything else from lucide-react.
3. Components per DESIGN_STYLE.md §9 (each with a CSS Module and a test): Button (primary, secondary, danger, ghost; loading and disabled states), IconButton, TextInput (visible label, error text), RoomCode (with copy-link button using navigator.share where available, else clipboard), SeatPlaque (all presence/turn/bot/away/takeover states, counts, miniature upcards), PileStatus (all copy variants from §8.5), ActionBar (selection summary "Play 2 × 9"), Toast + toast queue, Modal (focus trap, Escape, return focus), Drawer and BottomSheet, Chalkboard (room code + scores table), WinnerSign (swing-in, Shithead line), PubSign wordmark.
4. /styleguide screen: colour swatches (primitive and semantic, with the contrast ratios from DESIGN_STYLE.md §3.2), type scale, spacing and radii, shadows and glows, materials (table, brass, paper, chalkboard, beer mat), every component in every state, all 52 cards plus the back at all four sizes, and a card-state row.

Tests:
- Unit (Testing Library): roles, labels and keyboard behaviour for Card, Button, Modal (focus trap/restore), TextInput, RoomCode, ActionBar.
- Playwright visual baselines of /styleguide at 1440×900 and on the "iPhone 13" device profile, with reduced motion emulated; commit the baselines.
- Axe: /styleguide has no serious or critical violations.

Done when: npm run check and npm run test:e2e pass; the styleguide shows every item above.

Finish: commit, push, open a PR into main titled "Session 4: cards and design-system components", including two screenshots (desktop and phone) of /styleguide in the PR description. Do not merge.
````

**Check yourself:** open `/styleguide` on the preview URL on your phone and on a desktop. This is the moment to request visual changes — later sessions build on these components.

---

### Session 5 — Hearth, table scene and motion

**Prompt:**

````text
Read CLAUDE.md, DESIGN_STYLE.md §2, §6, §7, §8.5, §11 and src/styles/tokens.css. This is Session 5 of BUILD_PLAN.md §5: the scene the game is played in, and the animation layer. Use the components from Session 4.

Build:

1. <Hearth /> (src/ui/hearth/): canvas fire exactly per DESIGN_STYLE.md §7 — stone surround and oak lintel in CSS, logs, 40–60 flame particles with additive blending, embers, 30 fps cap, devicePixelRatio up to 2, pause when the tab is hidden, and a static CSS fallback for prefers-reduced-motion. Each frame sets --fire-intensity on document.documentElement (base + smoothed ±0.06 flicker). Expose flare() via a small store or context; flare raises intensity to 1.6 for 200ms and eases back over 500ms with doubled particles.
2. <TableScene /> (src/ui/table/): wall panelling, fireplace band (~18vh desktop, ~10vh phone), oak table using --material-table with the noise overlay, beer mat, stock (depth by count, count label, "Last orders — stock's dry" when empty), wastepile (top 4 cards, stable seeded rotation ±6° per card id, 3s at 85% opacity with dashed outline), PileStatus plaque, "N in the fire" counter near the hearth, and seat slots.
3. Seat layout: a pure function layoutSeats(playerCount, viewerSeatIndex, breakpoint) returning positions per DESIGN_STYLE.md §2.1 (desktop/tablet/phone, 2–5 players, viewer always bottom, clockwise order). Unit-test it.
4. Motion layer (src/ui/motion/): cards have stable DOM identity by card code; a FLIP helper using the Web Animations API animates cards between positions (deal, play, draw, pickup, burn-to-fire, downcard flip with failure shake) using the motion tokens and DESIGN_STYLE.md §11. Animations are presentational only, never block input, and degrade to cross-fades under reduced motion. The burn animation targets the hearth's screen position and calls flare().
5. Styleguide additions: a "Scene" section with controls for 2–5 players and buttons that trigger deal, play, draw, pickup, burn, quartet burn, downcard success and failure — driven by fake states, not the engine.

Tests:
- Unit: layoutSeats for every player count and breakpoint; pile rotation determinism.
- Playwright: for 2–5 players at 375×812, 768×1024, 1024×768 and 1440×900, no seat plaque, pile or stock bounding boxes overlap and nothing is off-screen; visual baselines with reduced motion; a check that the canvas pauses when the page is hidden (requestAnimationFrame stops).
- Performance: in the styleguide scene, measure the hearth's average frame script time over 3 s in Playwright (performance marks) and assert under 4 ms.

Done when: npm run check and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 5: hearth, table scene and motion" with desktop and phone screenshots. Do not merge.
````

**Check yourself:** on the preview URL, open `/styleguide`, trigger a burn and watch the pile fly into the fire. Check the fire on a phone for smoothness and battery heat.

---

### Session 6 — Playable table on a local driver

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules", BUILD_PLAN.md §3.1, §3.3, DESIGN_STYLE.md §2, §8, §9, §11, §13, §14. This is Session 6 of BUILD_PLAN.md §5: make a complete, playable table screen against the engine, with no network.

Build:

1. GameDriver interface (src/drivers/GameDriver.ts): subscribe(listener) giving GameState plus seat metadata (names, kind, presence, controller), viewerSeat, submit(move): Promise<Result<void>>, and dispose(). LocalDriver runs the engine in memory (with an optional seeded rng).
2. Zustand stores (src/state/): gameView (current state, viewer seat, derived legal moves via engine.legalMoves, current source, pile requirement) and selection (selected card codes; may only hold cards of one rank from the current source; selecting another rank replaces the selection; cleared after every state change).
3. Table screen (src/screens/Table/), composed from TableScene and Session 4 components:
   - Rearrange phase: RearrangeTray (tap a hand card then an upcard to swap; drag on pointer devices), Ready button, list of who is ready.
   - Play phase: hand fan with playable/unplayable/selected states, upcards and downcards interactive only when they are the current source (downcards: tap one to play it blind), ActionBar (Play enabled only for a legal selection; Pick up enabled when the pile is non-empty), PileStatus, SeatPlaques with turn glow and counts, toasts and copy from DESIGN_STYLE.md §13, motion from Session 5 driven by state.last diffs.
   - Finished: WinnerSign with the winner and the Shithead line; buttons Rematch and Leave (wired to callbacks).
   - Keyboard controls and live-region announcements (engine.describeAction) per DESIGN_STYLE.md §14.
   - Responsive layouts for phone, tablet and desktop per DESIGN_STYLE.md §2.1, including the phone bottom sheet placeholder.
4. A development-only route /dev/table (only registered when import.meta.env.DEV or in emulator/test builds) that runs a LocalDriver game for 2–5 seats where the viewer can switch which seat they control, to exercise every state. Support ?seed= and ?players=.

Tests:
- Unit: selection rules; ActionBar enabled states; source switching hand → up → down; keyboard handlers.
- Playwright on /dev/table with fixed seeds: complete rearrange; play a single card; play a set; burn with a 10 shows "Into the fire!"; quartet burn; pickup; upcard play; failed downcard with pickup; a full game to a winner with the WinnerSign showing; keyboard-only play of at least one full turn; axe has no serious or critical violations in rearrange, play and finished states.

Done when: npm run check and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 6: playable table (local)" with screenshots of rearrange, play and finished states on desktop and phone. Do not merge.
````

---

### Session 7 — Bots and practice mode

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules", BUILD_PLAN.md §3.1, §3.7. This is Session 7 of BUILD_PLAN.md §5.

Build:

1. src/bots/simpleBot.ts implementing BUILD_PLAN.md §3.7 exactly: chooseRearrange(player) and chooseMove(view, rng). The bot receives only a BotView (pile, stock count, its own hand/up/down — downcards as unknown slots — and public card counts), never other players' cards. Pure functions; rng injected.
2. BotRunner (src/drivers/BotRunner.ts): watches a driver; when the turn belongs to a seat it controls (kind "bot" or controller "bot"), waits a think delay (700–1200 ms, injectable; 0 in tests) then submits the bot's move; handles rearrange (bots are ready at deal via createGame's rearrange callback). It must never submit for a version it did not observe (pass the expected version and drop the move if state changed).
3. Practice mode: Home "Practice" → choose 1–4 bots and your name → a local game (LocalDriver + BotRunner) using the Table screen; Rematch uses chooseFirstSeat with the previous shitheads; Leave returns home. Works fully offline, no Firebase import on this route (check the bundle).
4. A simulation script (npm run sim) that plays N bot-only games (default 10,000) across 2–5 players with seeded rngs and prints: games finished, mean/max moves, burn counts, first-seat win rate.

Tests:
- Unit: rearrange priority; each play preference rule in §3.7; bots only ever choose moves present in legalMoves; BotView contains no opponent cards (type-level and runtime).
- Simulation in the unit suite: 2,000 seeded bot-only games (mix of 2–5 players) all finish within 2,000 moves with engine invariants intact. If any game fails to finish, investigate and fix the cause (do not raise the limit or remove the test); explain it in the PR.
- Playwright: Practice vs 1 bot and vs 4 bots, the human side driven by a test helper that always makes the first legal move through the UI, until the WinnerSign appears; then Rematch starts a new game.

Done when: npm run check, npm run sim and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 7: bots and practice mode" including the npm run sim output. Do not merge.
````

**Check yourself:** play a full practice game against bots on your phone via the preview URL. Report anything that feels wrong about the rules now — it is cheap to fix before multiplayer.

---

### Session 8 — Firebase foundations

**Prompt:**

````text
Read CLAUDE.md, BUILD_PLAN.md §2, §3.4, §3.5, §3.6 and DESIGN_STYLE.md §9 and §13. This is Session 8 of BUILD_PLAN.md §5. Use the Firebase Emulator Suite with project demo-shithead throughout; there is no network access to a real Firebase project in this session.

Build:

1. src/net/firebase.ts: initialise the Firebase app from the VITE_FIREBASE_* variables; when VITE_USE_EMULATORS is "true", use project "demo-shithead", connect Auth to 127.0.0.1:9099 and the Realtime Database to 127.0.0.1:9000 (namespace demo-shithead-default-rtdb). Load Firebase lazily so the Home and Practice routes do not include it in their initial bundle.
2. Auth: anonymous sign-in on first need; display name (1–20 chars, trimmed, stored in localStorage and on the auth profile). Name screen shown before creating or joining a room if no name is stored; editable from Home.
3. Rooms (src/net/rooms.ts): createRoom() — 4-letter code from ABCDEFGHJKLMNPQRSTUVWXYZ, created atomically (meta, seats/s0, members/{uid}) with collision retry (max 10); joinRoom(code) — reads meta and seats, refuses politely if not found, full (5 seats) or status "playing", otherwise claims the lowest free seat with a transaction on seats and writes members/{uid}; leaveRoom(); addBot()/removeBot() (host only; bot names "Landlord", "Barmaid", "Old Tom", "The Regular"); a /room/:code deep link that routes through the Name screen if needed, then joins.
4. Presence (src/net/presence.ts) exactly per BUILD_PLAN.md §3.6, plus a serverNow() helper using .info/serverTimeOffset.
5. Referee and host computation (pure functions in src/net/roles.ts, unit-tested): referee = online human with the earliest joinedAt; host migration rule after 60 s offline (TAKEOVER_MS configurable).
6. Lobby screen: Chalkboard with the RoomCode and copy/share link, seat list (2–5) with presence and bot badges, host controls (Add bot, Remove bot, Start game — enabled with 2+ seats; Start can be a stub that sets status "playing" until Session 9), non-host waiting copy "Pull up a chair — share the code below", Leave button.
7. database.rules.json implementing the BUILD_PLAN.md §3.5 access matrix exactly, respecting the listed gotchas.

Tests:
- tests/rules/ with @firebase/rules-unit-testing: for every row of the §3.5 matrix, at least one allowed and one denied case, including: unauthenticated denied everywhere; signed-in non-member can read meta and seats but not game, chat, presence, members or results; create room only as yourself; cannot overwrite an existing room's meta as a non-member; claim only an empty seat and only for yourself; cannot claim during "playing"; host-only bot seats; host may vacate a left: true seat; any member may set controller; members/presence self-only; game version must increment by exactly 1 and updatedBy must be you; only the host may write version 1, and only over no game or a finished game; results write-once; chat create-only with uid = you, 1–200 chars, ts = now; host can delete the room, others cannot; invalid room codes rejected.
- tests/integration/: createRoom/joinRoom/leaveRoom flows against the emulator, including the seat race (two clients joining at once get different seats) and the code-collision retry.
- Playwright (two browser contexts): A creates a room; B joins by typing the code; both lobbies show both players; A adds a bot; B closes their page and A sees B go offline; the deep link /room/CODE works for a third context.

Done when: npm run check, npm run test:rules, npm run test:integration and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 8: Firebase foundations". The PR description must note that merging deploys these database rules to the live project. Do not merge.
````

**Check yourself:** after merging, in the Firebase console › Realtime Database › Rules, confirm the deployed rules match `database.rules.json`. Create a room on the live site from two devices.

---

### Session 9 — Live multiplayer

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules", BUILD_PLAN.md §2, §3.3–§3.7. This is Session 9 of BUILD_PLAN.md §5: real-time multiplayer on the Firebase Realtime Database, using the Emulator Suite (project demo-shithead) for all development and tests.

Build:

1. FirebaseDriver (src/drivers/FirebaseDriver.ts) implementing GameDriver: subscribes to rooms/{code}/game (fromDb), seats, presence and meta; submit(move) uses the transaction protocol in BUILD_PLAN.md §3.6 exactly (handle the initial null value; re-validate on every retry; abort with STALE_OR_ILLEGAL; version + 1; updatedBy; serverTimestamp). Surface aborted moves as a gentle toast, not an error page.
2. Starting a game (host): createGame with cryptoRng (or the ?seed= value in emulator mode only), bot seats pre-arranged and ready, firstSeat from chooseFirstSeat (game 1 random; rematches from the previous results' shitheads, ignoring departed seats); write game with version 1 and set meta status "playing" and gameNumber + 1 atomically.
3. Rearrange phase over the network: each player's swaps and Ready as moves; everyone sees who is ready.
4. Referee duties (src/net/referee.ts), run only on the client that roles.ts says is referee: BotRunner for seats with kind "bot" or controller "bot"; disconnect takeover after TAKEOVER_MS (60 s; overridable in emulator mode via ?takeoverMs=); host migration; writing results/g{n} when phase becomes "finished" and setting meta status "finished".
5. Seat UI states: "Stepped outside" with a 60 s ring countdown (server time); "The landlord's playing for {Name}"; on reconnect the player's client sets controller back to "self" and everyone sees "{Name}'s back at the table".
6. Leave during a game: confirm dialog; sets left: true and controller "bot", removes membership, returns home; the bot finishes for them.
7. Rejoin: reloading /room/{code} resumes the seat and the game view.
8. Rematch (host) per BUILD_PLAN.md §3.6, removing seats with left: true. Joining is allowed between games when a seat is free.
9. Room scoreboard on the Chalkboard, derived from results (wins, times Shithead, games), in the right rail on desktop and the bottom sheet "Scores" tab on phones.
10. The Table screen now accepts either driver: /room/:code uses FirebaseDriver; /practice keeps LocalDriver.

Tests:
- Integration (emulator): two simulated clients play a seeded 2-player game to completion via FirebaseDriver; concurrent submits for the same version → exactly one applies; an illegal move is rejected without changing state; results written exactly once even when two clients both think they are referee; takeover after a short TAKEOVER_MS; reclaim on reconnect; rematch first-seat selection.
- Playwright (emulator, multiple browser contexts, seeded): a 2-human game played to a winner through the UI; a 3-seat game with 2 humans and 1 bot; a disconnect where one context goes offline, the bot takes over after ?takeoverMs=2000 and the game continues, then the player reconnects and reclaims the seat; reload mid-game resumes; rematch starts with the previous Shithead.

Done when: npm run check, npm run test:rules, npm run test:integration and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 9: live multiplayer". Do not merge.
````

**Check yourself:** on the PR preview URL, play a real game with a friend on two devices. Turn one phone's Wi-Fi off mid-game and check the takeover and reclaim.

---

### Session 10 — Chat, sound and settings

**Prompt:**

````text
Read CLAUDE.md, BUILD_PLAN.md §3.4–§3.6, DESIGN_STYLE.md §9, §12, §13, §14. This is Session 10 of BUILD_PLAN.md §5.

Build:

1. Chat (src/net/chat.ts + ChatPanel): send (trimmed, 1–200 chars, counter), live list of the last 100 messages, own messages right-aligned on parchment-200, banter chips from DESIGN_STYLE.md §13 that send instantly, unread badge when the panel is closed, auto-scroll unless the user has scrolled up, desktop right rail and phone bottom-sheet "Chat" tab. Messages render as plain text only (no HTML, no links auto-rendered).
2. Audio engine (src/audio/): one AudioContext created/resumed on the first user gesture; master, effects and ambience gain nodes; every sound in DESIGN_STYLE.md §12 synthesised with the given recipe; ambience (fire crackle + room tone) as a start/stop loop; an event mapper that turns state.last diffs (play, draw, pickup, flip, failed downcard, burn, your turn, win) into sounds, in both LocalDriver and FirebaseDriver games.
3. Settings store (persisted in localStorage): master volume, effects on/off + volume, ambience on/off + volume (defaults per §12). SoundToggle brass icon button and popover on the Table screen and Home.
4. Respect prefers-reduced-motion for nothing audio-related, but ensure mute applies instantly and nothing plays before a gesture.

Tests:
- Unit: settings persistence and defaults; event mapper (given state transitions → expected sound names) with a fake audio backend; chat input validation.
- Rules tests already cover chat; add any missing cases you find.
- Playwright (emulator, two contexts): a chat message and a banter chip from A appear in B; unread badge appears and clears; settings persist across reload; no AudioContext is created before the first click (check via an injected spy).

Done when: npm run check, npm run test:rules, npm run test:integration and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 10: chat, sound and settings". Do not merge.
````

**Check yourself:** listen on headphones and on a phone speaker; ask for recipe changes if any sound is harsh.

---

### Session 11 — Hardening and launch

**Prompt:**

````text
Read CLAUDE.md, README.md, BUILD_PLAN.md (all), DESIGN_STYLE.md (all). This is Session 11 of BUILD_PLAN.md §5, the final session: make the game robust, accessible and ready to share.

Do:

1. Accessibility: run @axe-core/playwright on every screen and state (Home, Name, Lobby host and guest, Table rearrange/play/finished, Practice, Rules, Styleguide, NotFound) and fix all serious and critical issues. Add a keyboard-only end-to-end test that plays a full practice game. Verify every live-region announcement from DESIGN_STYLE.md §14. Verify 200% text zoom and 320px width layouts.
2. Responsive QA: Playwright screenshots of every screen at 375×812, 768×1024, 1024×768 and 1440×900; fix overlaps, clipping and safe-area issues (iOS notch and home bar via env(safe-area-inset-*)).
3. Error and edge states, with copy from DESIGN_STYLE.md §13: connection lost banner (.info/connected false) with automatic recovery; room not found; table full; game in progress; invalid name; 404; Firebase not configured (clear message instead of a crash).
4. Rules screen (/rules): the README "House rules" rewritten as friendly chalkboard copy with small card illustrations, linked from Home and from a Table menu. Keep it in sync with the README (add a test that every rule heading in README "House rules" has a matching section).
5. Room tidy-up: when the host leaves a lobby and no other human is present, delete the room; document that abandoned rooms otherwise remain (well within the free plan's 1 GB).
6. Performance: initial JS for Home under 250 KB gzip (Firebase lazy-loaded); Lighthouse (Chromium at PW_CHROMIUM_PATH if needed) mobile performance ≥ 85 and accessibility ≥ 95 on Home and Practice; fix regressions.
7. Meta: page titles per route, favicon and apple-touch icon generated from the hearth-flame SVG, theme-color oak-950, Open Graph title and description, web app manifest (no service worker).
8. Update README.md: status (playable), feature list as built, scripts, and a "Playing with friends" section. Add a launch checklist to the PR description: Firebase setup complete, rules deployed and verified in the console, Anonymous auth on, live URL tested on iOS Safari, Android Chrome and desktop, Spark limits noted (100 simultaneous database connections).

Done when: npm run check, npm run test:rules, npm run test:integration and npm run test:e2e pass; Lighthouse targets met; no serious/critical axe issues.

Finish: commit, push, open a PR into main titled "Session 11: hardening and launch". Do not merge.
````

**Check yourself:** run through the launch checklist in the PR, merge, and share `https://<your-project-id>.web.app` with friends.

---

### Custom rules (Sessions 12–15)

Sessions 12–15 let a host choose **which card does which**: any rank can hold any power. For example, the "seven or lower" power can sit on a 5 and mean "5 or lower". There are also a few table-wide switches. Today's README rules become the default rule set, `HOUSE_RULES`, and a game played under it must behave exactly as it does now.

These sessions change two locked decisions (§2 "Rules" and "Seven"). Pasting the Session 12 prompt is the owner's instruction to amend them; no later session may change §2 further.

**Rule set, shared by all four sessions:**

```ts
type Power = 'none' | 'reset' | 'invisible' | 'lowerOrEqual' | 'burn';
interface RuleSet {
  v: 1;
  powers: Record<Rank, Power>;        // one power per rank; a power may sit on several ranks
  quartet: { on: boolean; size: 3 | 4; invisibleBreaksRun: boolean };
  burnPlaysAgain: boolean;            // after a burn, the same player plays again
  lowerOrEqualSurvivesInvisible: boolean;
}
```

- `HOUSE_RULES` = 2 reset, 3 invisible, 7 lowerOrEqual, T burn, everything else none; quartet on, size 4, invisible breaks the run; `burnPlaysAgain` and `lowerOrEqualSurvivesInvisible` true.
- `lowerOrEqual` takes its threshold from its own rank: on a 5 the next card must be 5 or lower, or a reset, invisible or burn card.
- Only powers that exist in the engine may be offered. New powers (reverse, skip and so on) need their own owner-approved rule change via §6.
- Wire format: one compact string, e.g. `"2r3i7lTb;q4b;p1;s1"`, with `encodeRules`/`decodeRules` in `src/engine/`. Decoding is tolerant, and a missing or invalid value decodes to `HOUSE_RULES`.

---

### Session 12 — Custom rules I: engine rule sets

**Prompt:**

````text
Read CLAUDE.md, README.md "House rules", BUILD_PLAN.md §2, §3 and the "Custom rules (Sessions 12–15)" preamble in §5. This is Session 12 of BUILD_PLAN.md §5. I, the owner, authorise the change to BUILD_PLAN.md §2 described below; make no other change to §2.

Goal: the engine plays under any valid RuleSet. Under HOUSE_RULES it behaves exactly as it does today. No UI or network changes beyond what is needed to compile.

1. Docs first:
   - BUILD_PLAN.md §2: "Rules" becomes "README.md › House rules is canonical for the default rule set (HOUSE_RULES); hosts may choose a custom rule set per §5 Sessions 12–15".
   - "Seven" becomes "Default: next card must be 7 or lower; the lowerOrEqual power may be moved to any rank".
   - README.md "House rules": add one short opening paragraph saying these are the default rules and that a host may reassign card powers. Do not change any other rule text.
2. src/engine/ruleset.ts: the Power and RuleSet types, HOUSE_RULES, validateRuleSet(r: unknown): Result<RuleSet> (new RuleErrorCode 'INVALID_RULES'), encodeRules/decodeRules, and describeRules(r) returning British English lines for the Rules screen and lobby summary (e.g. "5 — five or lower").
3. GameState gains `rules: RuleSet`; createGame takes an optional `rules`, defaulting to HOUSE_RULES and validated. toDb/fromDb carry it as the encoded string in `game/rules`; a missing field means HOUSE_RULES.
4. Replace every hard-coded power rank with a lookup on the rule set:
   - rules.ts: effectiveTop, pileRequirement, isLegalRank, isQuartetOnTop take the RuleSet. Quartet size comes from the rule set, and invisibleBreaksRun decides whether an invisible card breaks the run.
   - cards.ts: isSpecial becomes rule-aware (or moves to ruleset.ts).
   - game.ts: the burn check uses the 'burn' power, and the same player plays again only when burnPlaysAgain.
   - pileRequirement.kind 'sevenOrLower' is renamed 'lowerOrEqual'.
   - LastAction.burned 'ten' is renamed 'burnCard'. fromDb still reads 'ten' from older games.
   - Update every caller outside the engine so the build stays green. ScenePlayground duplicates pileRequirement; make it call the engine.
5. legalMoves, currentSource and describeAction use the state's rules.
6. Tests:
   - Every existing engine test passes unchanged, apart from the renames.
   - New table-driven legality tests under at least three non-default rule sets: lowerOrEqual on 5; burn on J with 10 powerless; no invisible card; quartet size 3; quartet off.
   - Property test (fast-check): for random seeded games, the default path and an explicit HOUSE_RULES produce identical states move for move.
   - validateRuleSet rejects malformed input, and encode/decode round-trips every valid rule set (fast-check arbitrary over RuleSet).
   - Input states are never mutated.

Done when: npm run check passes, engine coverage stays ≥ 95%, and npm run sim gives the same summary as on main for the same seed.

Finish: commit, push, open a PR into main titled "Session 12: custom rules I — engine rule sets". List every place a power rank was hard-coded and how it is now resolved. Do not merge.
````

**Check yourself:** the PR's §2 diff touches only the Rules and Seven rows; `npm run sim` output matches `main`.

---

### Session 13 — Custom rules II: bots and simulation

**Prompt:**

````text
Read CLAUDE.md, BUILD_PLAN.md §3.7 and the "Custom rules (Sessions 12–15)" preamble in §5. This is Session 13 of BUILD_PLAN.md §5.

1. src/bots/simpleBot.ts: derive every rank list from the game's RuleSet instead of hard-coded ranks:
   - the rearrange priority: burn, reset, invisible, then non-power ranks high to low, with lowerOrEqual ranks valued by their threshold;
   - the "special" set in play step 2;
   - the order in step 3: invisible, reset, burn, with burn first when the pile has 6 or more cards.
   Under HOUSE_RULES the bot's choices must be identical to today's (assert with a seeded comparison test). Bots still see only the pile, their own cards, public counts and the rule set.
2. npm run sim gains `--rules <encoded>` and `--random-rules`. With `--random-rules`, each game draws a valid RuleSet from the seeded rng, and the summary adds per-rule-set average turns and any game hitting the turn cap.
3. Run `npm run sim -- --random-rules --games 20000 --seed 1` and report the results in the PR. If any rule set can make a game fail to finish (turn cap reached) or crash, add the narrowest validation to validateRuleSet that prevents it, with a test. Do not add other restrictions: list candidates in the PR instead.

Done when: npm run check passes; the random-rules simulation finishes with no crashes and no capped games after any validation you added.

Finish: commit, push, open a PR into main titled "Session 13: custom rules II — bots and simulation". Do not merge.
````

**Check yourself:** read the PR's list of validation rules added and candidates rejected; decide on the candidates before Session 14.

---

### Session 14 — Custom rules III: rules panel and Practice

**Prompt:**

````text
Read CLAUDE.md, DESIGN_STYLE.md (all), src/styles/tokens.css and the "Custom rules (Sessions 12–15)" preamble in BUILD_PLAN.md §5. This is Session 14 of BUILD_PLAN.md §5. Practice only: no network changes.

1. src/ui/RulesPanel/:
   - Presets: "The Snug" (HOUSE_RULES), plus "Custom", which is selected automatically on any edit.
   - A grid of the 13 ranks, each with a labelled power picker (None, Reset, Invisible, Lower or equal, Burn) and a short live caption from describeRules (e.g. "5 — five or lower").
   - Switches for the quartet (on, size 3/4, invisible breaks the run), "Burn plays again" and "Lower-or-equal survives an invisible card".
   - Validation errors from validateRuleSet show inline and disable Deal.
   - A read-only mode shows the summary only.
   - Tokens only, 44px targets, keyboard operable, labelled controls, WCAG 2.2 AA. Copy in the DESIGN_STYLE.md §13 voice; add any new strings to §13.
2. Practice: the panel sits before the deal. The chosen rule set persists in the settings store (localStorage, encoded string) and is passed to LocalDriver/createGame.
3. Rule-aware display:
   - CardFace picks the power icon by the card's power under the current rules, not by rank. Cards with no power show none, including a 7 whose power has moved.
   - pileStatusText uses the 'lowerOrEqual' kind and its rank ("Five or lower").
   - The audio event mapper uses 'burnCard'.
   - describeAction and announcements name the power where relevant.
4. Rules screen: when opened from a table, show that game's rules from describeRules above the canonical text, and label the README text "Default house rules". The existing heading-sync test must still pass.
5. Add the panel to /styleguide.

Tests:
- Component tests for the panel: preset switching, edits flip to Custom, invalid sets disable Deal, keyboard operation.
- CardFace icon by power.
- pileStatusText for a moved lowerOrEqual.
- Playwright: set lowerOrEqual on 5 in Practice, deal with a fixed ?seed=, and confirm the pile status reads "Five or lower" after a 5 is played. Axe on the panel.
- Visual: add the panel to the visual suite. Do not commit locally recorded baselines; add the update-visual-baselines label to the PR.

Done when: npm run check, npm run test:e2e, npm run size and npm run lighthouse pass.

Finish: commit, push, open a PR into main titled "Session 14: custom rules III — rules panel and Practice". Do not merge.
````

**Check yourself:** play a Practice game with the burn moved to the Jack and the seven power on the 5; the bots should cope.

---

### Session 15 — Custom rules IV: live tables

**Prompt:**

````text
Read CLAUDE.md, BUILD_PLAN.md §3.4–§3.6 and the "Custom rules (Sessions 12–15)" preamble in §5. This is Session 15 of BUILD_PLAN.md §5.

1. Data model (update §3.4 in BUILD_PLAN.md):
   - `rooms/{code}/rules`: the encoded rule set, chosen by the host.
   - `game/rules`: a copy taken at deal, which fixes the rules for that game.
   - `results/g{n}/rules`: the encoded rule set the game was played under.
2. Security rules (update §3.5 and database.rules.json):
   - `rules` is readable by any signed-in user, like meta.
   - Only the host may write it, and only while meta/status is "lobby" or "finished".
   - It must be a string matching the encoded format's pattern, of at most 64 characters.
   - `game/rules` and `results/$g/rules` must be strings of the same pattern.
   - Rules tests cover: host writes in the lobby; non-host write denied; write during "playing" denied; malformed string denied.
3. src/net/: read and write room rules. Starting a game and a rematch use the room's current rules; a missing value means HOUSE_RULES.
4. Lobby:
   - The host sees the RulesPanel.
   - Guests see it read-only, with a polite notice when the host changes the rules (copy added to DESIGN_STYLE.md §13).
   - The Table screen's menu links to the game's rules.
5. Scoreboard: show a small "Custom rules" mark on results played under a non-default set. Do not separate the tallies.

Tests:
- Integration: the host changes the rules in the lobby; a guest sees them; a game starts with them; a rematch keeps them; a rules change between games applies to the next game only.
- Playwright (two contexts): the host sets burn on J and starts with a fixed seed; the guest's pile status and card icons follow the custom rules; a Jack burns the pile for both players.
- Axe on the lobby with the panel open.

Done when: npm run check, npm run test:rules, npm run test:integration and npm run test:e2e pass.

Finish: commit, push, open a PR into main titled "Session 15: custom rules IV — live tables". Do not merge.
````

**Check yourself:** on two devices, change the rules in the lobby, play a game, rematch, and check the scoreboard mark.

---

## 6. Continuation and fix-up prompts

**Continue an unfinished session:**

````text
Read CLAUDE.md and BUILD_PLAN.md. Session <N> was started but not finished. Check out its branch <branch-name>, read the open pull request <PR link> and its description, compare the work against every item and "Done when" condition of Session <N> in BUILD_PLAN.md §5, finish what is missing, make all listed checks pass, push to the same branch and update the PR description. Do not merge.
````

**Fix something after a review:**

````text
Read CLAUDE.md. In the game, <describe exactly what you saw, where, on which device, and what you expected>. Find the cause, fix it with a test that fails before the fix, run npm run check (and the relevant rules/integration/e2e suites), and open a pull request into main titled "Fix: <short description>". Do not merge.
````

**Change a rule** (rules are locked, so say so explicitly):

````text
Read CLAUDE.md. I am changing a house rule: <old rule> becomes <new rule>. Update README.md "House rules" and BUILD_PLAN.md §2 accordingly, then the engine, bots, describeAction, the Rules screen and every affected test. Run all suites and open a pull request into main titled "Rule change: <short description>". Do not merge.
````
