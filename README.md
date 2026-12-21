# Shithead

An online, real-time multiplayer version of the card game **Shithead**, set at an oak table in a country pub beside a roaring fire.

> **Status:** playable. Practise against the house bots, or open a table and play friends live. Built in the eleven sessions described in [BUILD_PLAN.md](BUILD_PLAN.md).

---

## Features

- **2–5 players** per table, one standard 52-card pack, the [house rules](#house-rules) below.
- **Private tables** opened from Home and joined by a 4-letter code or a shared link (`/room/KTRB`). No accounts: pick a name and sit down.
- **Live play** over Firebase Realtime Database: every move is a versioned transaction, so two players can never both act on the same state.
- **House bots** to fill empty chairs, and a **Practice** mode against 1–4 of them that works offline and never loads Firebase.
- **Stepping outside:** a player who drops out keeps their seat for 60 seconds, then the landlord (a bot) plays it until they come back. Reloading the page resumes your seat.
- **Rematches** at the same table, led by the last game's Shithead, with a running **chalkboard scoreboard** of wins, Shithead finishes and games.
- **Chat** with banter chips, and an unread badge when the panel is folded away.
- **Synthesised sound** (card snaps, burns, the turn chime) and optional fire-and-room ambience, with settings that stick.
- **House rules** screen (`/rules`), also open from the table's menu mid-game.
- **Responsive:** phone, tablet and desktop layouts, with room for the notch and home bar.
- **Accessible:** full keyboard play (←/→, Space, Enter, P to pick up, R to read the pile), a live region that announces every move, screen-reader card names, 200% text zoom and 320px layouts; WCAG 2.2 AA target, checked with axe on every screen.
- **Recovers by itself:** a "Lost the connection. Trying again…" banner while the connection is down; polite refusals for a wrong code, a full table or a game in progress; a clear message instead of a crash when a build has no Firebase project.
- The cosy country-pub design system "The Snug" — see [DESIGN_STYLE.md](DESIGN_STYLE.md).

---

## Playing with friends

1. Open the site and press **Start a table**. Give the landlord a name for the slate.
2. Share the table: read out the four-letter code on the chalkboard, or press the link button beside it to send the link.
3. Friends press **Join a table** and type the code, or just open the link.
4. Short of players? The host can **Add bot** to fill a chair (up to five at a table).
5. The host presses **Start game**. Everyone sets out their table cards, presses **Ready**, and play begins.
6. After the game the host can deal a **Rematch**; the chalkboard keeps the score. Newcomers can pull up a chair between games.

Good to know:

- A game in progress can't be joined; wait for the next round.
- If your connection drops, you have 60 seconds before the landlord takes your seat. Reopen the page to take it back.
- **Leave the table** during a game hands your cards to the landlord for the rest of it.
- When the host leaves a lobby and no other player is at the table, the table is cleared away. Tables left any other way (everyone simply closes the page) stay in the database: each is around 10 KB plus its chat, so the free plan’s 1 GB holds tens of thousands of them.
- The free (Spark) plan allows **100 simultaneous database connections**: one per open browser tab at a table, so roughly 20 full tables at once.
- All cards are shared with every player's browser (there is no server): someone with developer tools could peek. It's a game between friends.

---

## House rules

This section is the **canonical rules specification**. The game engine implements exactly what is written here.

### Cards

- One standard 52-card pack. Aces are high.
- Rank order, low to high: 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A.
- 2, 3, 7 and 10 have special powers (below).

### Deal

- 2–5 players. Seats are ordered clockwise; play moves clockwise.
- Each player receives, in this order: 3 **downcards** face down in a row, 3 **upcards** face up on top of them, and 3 **hand cards**.
- The remaining cards form the face-down **stock**.

### Rearranging

- Before play, each player may swap any of their hand cards with any of their upcards, as many times as they like. Downcards cannot be seen or moved.
- Each player presses **Ready** when done. Play begins when every player is ready (bots are ready immediately).

### Who goes first

- First game in a room: a random player.
- Rematches: the player who held the **most cards** (hand + upcards + downcards) when the previous game ended. Ties are broken randomly. If that player has left the room, a random player goes first.

### Card sources

A player plays from exactly one source on each turn:

1. **Hand cards**, while they have any.
2. **Upcards**, only when their hand is empty **and** the stock is empty.
3. **Downcards**, only when their hand and upcards are both empty.

Cards from different sources may never be combined in one play (for example, a last hand card cannot be played together with a matching upcard).

### The effective top card

- The **effective top card** is the topmost card of the wastepile that is **not a 3**.
- If the wastepile is empty, or contains only 3s, there is no effective top card.

### A legal play

A play is **one or more cards of the same rank** (a "set") from the current source. Downcards are the exception: exactly one, chosen blind.

A set is legal if its rank is:

- **2** — always legal.
- **3** — always legal.
- **10** — always legal.
- Any other rank, and:
  - there is no effective top card, **or**
  - the effective top card is a **2**, **or**
  - the effective top card is a **7** and the rank is **7 or lower**, **or**
  - the effective top card is anything else and the rank is **equal to or higher** than it.

### Special cards

- **2 — reset.** Playable on anything; anything may follow it.
- **3 — invisible.** Playable on anything. It is ignored when deciding what the next card must beat: the next player plays against the card beneath it (the effective top card).
- **7 — seven or lower.** The next card must be 7 or lower (2–7), or a 10. The restriction lasts while the 7 is the effective top card, so it survives a 3 played on top of it.
- **10 — burn.** Playable on anything, including an empty pile. The wastepile, including the 10, is removed from the game. The same player then plays again.
- **Quartet — burn.** If, after a play, the top **four** cards of the wastepile are the same rank, the pile is burned exactly as for a 10. This applies whether one player played all four or the four were built up across several turns. The four must be **consecutive** on the pile: a 3 between them breaks the run (8, 8, 3, 8 does not burn when another 8 lands). Four 3s, four 2s and four 7s burn like any other quartet.

### Resolving a play, in order

1. The cards are placed on the wastepile.
2. **Burn check:** if the play contained a 10, or the top four cards are a quartet, the wastepile is burned.
3. **Draw:** if the player now holds fewer than 3 hand cards and the stock is not empty, they draw from the stock until they hold 3 or the stock is empty.
4. **Win check:** if the player now has no hand cards, no upcards and no downcards, they **win** and the game ends immediately.
5. **Next turn:** if the pile was burned, the same player plays again (from their current source, onto the empty pile). Otherwise play passes to the next player clockwise.

### Picking up

- Instead of playing, a player may pick up the whole wastepile into their hand whenever the pile is not empty — they must if they have no legal play.
- Picking up **ends the turn**; play passes to the next player clockwise.
- A player whose pile is empty always has a legal play, so can never be forced to pick up.

### Upcards

- When a player's hand is empty and the stock is empty, they play from their upcards. One upcard or several of the same rank may be played together.
- If they cannot (or choose not to) play an upcard, they pick up the wastepile. They must then play from their hand until it is empty before returning to their upcards.

### Downcards

- When hand and upcards are both empty, the player chooses one downcard without seeing it. It is turned face up and placed on the wastepile.
- If it is a legal play, it resolves normally (including burns; after a burn the player plays again, again with a single blind downcard).
- If it is **not** a legal play, the player picks up the whole wastepile, including that card, and their turn ends. They must then play from their hand until it is empty before playing any more downcards.

### End of the game

- The game ends the moment one player has no cards left; that player **wins**.
- The player holding the most cards at that moment is the round's **Shithead** (ties: every tied player is marked). They lead the next game.

---

## Tech stack

| Concern | Choice |
|---|---|
| Frontend | React, TypeScript, Vite |
| State | Zustand |
| Styling | CSS Modules on design tokens ([`src/styles/tokens.css`](src/styles/tokens.css)) |
| Realtime backend | Firebase Realtime Database (Spark / free plan), region `europe-west1` |
| Identity | Firebase Anonymous Authentication + display name |
| Hosting | Firebase Hosting, deployed by GitHub Actions |
| Unit tests | Vitest, fast-check (property tests) |
| Rules tests | `@firebase/rules-unit-testing` against the Firebase Emulator Suite |
| End-to-end | Playwright against the Emulator Suite |
| Fonts | Alfa Slab One, Work Sans, Caveat (self-hosted via Fontsource, SIL OFL); card indices are outlines baked from Fraunces |
| Audio / art | Generated in code: SVG, CSS, canvas, Web Audio |

### Architecture in brief

- **Shared, client-validated state.** The full game state for a room lives at `/rooms/{code}/game` and is readable by everyone in the room. This is a deliberate trade-off for the free plan: there is no server, so a player with developer tools could see hidden cards. It suits games between friends.
- **Pure engine.** All rules live in `src/engine/` as pure TypeScript functions with no React or Firebase imports. Every client runs the same engine.
- **Moves as transactions.** A client applies its move with the engine inside a Realtime Database transaction on the game node; a `version` counter guarantees moves apply in order and stale or duplicate moves are rejected.
- **Referee client.** The longest-seated connected human acts as "referee" for duties no single player owns: running bots, and handing a disconnected player's seat to a bot after 60 seconds. If the referee leaves, the next client takes over automatically.
- **Presence** uses the Realtime Database `.info/connected` and `onDisconnect()`.

Full data model and security rules are specified in [BUILD_PLAN.md](BUILD_PLAN.md).

---

## Repository layout

```
.
├── .github/workflows/      CI, preview and live deploys
├── e2e/                    Playwright end-to-end tests (a11y, responsive, live tables)
├── public/                 Favicon, app icons and web app manifest (npm run icons)
├── scripts/                Bot simulation, card glyphs, icons, bundle budget, Lighthouse
├── src/
│   ├── engine/             Pure rules engine (no React, no Firebase)
│   ├── bots/               Bot strategy
│   ├── drivers/            LocalDriver, FirebaseDriver, BotRunner
│   ├── net/                Firebase: auth, rooms, presence, referee, chat
│   ├── state/              Zustand stores
│   ├── audio/              Web Audio synthesis
│   ├── ui/                 Design-system components, cards, hearth, icons
│   ├── screens/            Home, Name, Practice, Lobby, Table, Rules, Styleguide, NotFound
│   └── styles/             tokens.css, global.css
├── tests/
│   ├── rules/              Database security-rules tests
│   └── integration/        Networking tests against the emulators
├── database.rules.json
├── firebase.json
├── .firebaserc
├── BUILD_PLAN.md
├── DESIGN_STYLE.md
├── LICENSE.md
└── README.md
```

---

## Getting started

Prerequisites: Node.js 22 LTS or later, Java 21 or later (for the Firebase emulators).

```bash
npm install
```

```bash
npm run dev:emu
```

Runs Vite and the Firebase Emulator Suite together, using the offline demo project `demo-shithead`. No Firebase account is needed for local development.

To run against the real Firebase project, copy `.env.example` to `.env.local` and fill in the web-app config values from the Firebase console, then `npm run dev`. A build without those values still runs Home, Practice and the Rules; the live-table routes explain that the pub isn't open yet.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (real Firebase config from `.env.local`) |
| `npm run dev:emu` | Firebase emulators + Vite in emulator mode |
| `npm run emu` | Firebase Auth + Realtime Database emulators only |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run check` | Lint, type-check and unit tests (must pass before every PR) |
| `npm run lint` / `npm run typecheck` / `npm test` | The three parts of `check` |
| `npm run test:rules` | Security-rules tests against the emulators |
| `npm run test:integration` | Networking tests against the emulators |
| `npm run test:e2e` | Playwright end to end: screens, accessibility (axe), responsive layouts, live tables |
| `npm run sim` | 10,000 seeded bot-only games, summarised (`-- --games N --seed S`) |
| `npm run size` | After `build`: Home's initial JavaScript (gzip) against its 250 KB budget |
| `npm run lighthouse` | After `build`: Lighthouse mobile on Home and Practice (performance ≥ 85, accessibility ≥ 95) |
| `npm run icons` | Regenerate the favicon and app icons in `public/` from the hearth flame |
| `npm run format` | Prettier |

---

## Deployment

- Every pull request: lint, type-check, unit, rules and end-to-end tests, then a Firebase Hosting **preview channel** with its URL posted on the PR.
- Every merge to `main`: deploy Hosting and Realtime Database rules to the live site.

Required GitHub configuration (set once):

| Kind | Name | Value |
|---|---|---|
| Secret | `FIREBASE_SERVICE_ACCOUNT` | JSON key of the deploy service account |
| Variable | `FIREBASE_PROJECT_ID` | Your Firebase project ID |
| Variables | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | From the Firebase web-app config |

---

## Documents

- [BUILD_PLAN.md](BUILD_PLAN.md) — session-by-session build plan with Claude Code prompts
- [DESIGN_STYLE.md](DESIGN_STYLE.md) — the "Snug" design system
- [`src/styles/tokens.css`](src/styles/tokens.css) — design tokens
- [LICENSE.md](LICENSE.md) — licence

## Licence

Copyright © 2026 mxtdnl. All rights reserved. See [LICENSE.md](LICENSE.md).
