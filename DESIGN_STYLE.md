# Design Style — "The Snug"

The visual and audio design system for **Shithead**. Every screen is a seat at an oak table in the snug of a country pub, an inglenook fire roaring at the far end of the room.

Token values live in [`src/styles/tokens.css`](src/styles/tokens.css). This document explains how to use them. If the two disagree, `tokens.css` is correct and this file must be updated.

---

## 1. Principles

1. **Warm, never dim.** The room is dark wood and firelight, but every piece of game information meets WCAG 2.2 AA contrast. Atmosphere is never paid for with legibility.
2. **One light source.** All light comes from the fireplace at the top of the scene. Highlights sit on top edges, shadows fall downward, the table glows brightest nearest the fire. Never add a second light direction.
3. **Tactile.** Cards are card stock on wood; buttons are brass plaques; scores are chalk. Every surface is a material that could exist in a pub.
4. **Calm, then a moment.** Idle motion is slow (fire flicker, nothing else). Motion is spent on game events: a play, a pickup, and above all a **burn**, when the pile is thrown into the fire.
5. **State at a glance.** A player must always see, without reading: whose turn it is, what they must beat, which of their cards are playable, and how many cards everyone holds.
6. **Generated, not imported.** Every card, texture, flame and sound is produced in code (SVG, CSS, canvas, Web Audio). No image or audio files are shipped, except fonts and the app icons in `public/`, which `scripts/generate-icons.mjs` renders from the hearth flame in the token colours (browsers and home screens need PNGs).

---

## 2. Scene composition

The screen is a single scene, viewed from the player's chair.

| Layer (back → front) | What it is | Built with |
|---|---|---|
| Room | Dark oak panelled wall (`--color-room`) | CSS gradients |
| Fireplace | Stone surround and live flames, top-centre | CSS + `<canvas>` |
| Table | Oak planks lit by the fire (`--material-table`) | CSS gradients + noise |
| Table objects | Stock deck, beer mat under the wastepile, players' up/down cards | SVG + CSS |
| Hand | The player's own hand cards, fanned at the bottom | SVG cards |
| Chrome | Seat plaques, pile-status plaque, action bar, chalkboard, chat | Components |
| Overlays | Modals, drawers, toasts | Components |

**Light:** `--glow-hearth` radiates from 50% 0% (top-centre). `--fire-intensity` (registered with `@property`) drives it; animate it on `document.documentElement` only, because the material tokens resolve it at `:root`.

**The burn:** when a 10 or quartet burns the pile, the pile's cards arc upward towards the fireplace, shrink and fade, the fire flares (`--fire-intensity` 1 → 1.6 → 1 over `--dur-burn`) and ember particles rise. This is the signature moment of the design.

### 2.1 Layout

**Desktop and tablet landscape (≥ 1024px)**
- Fireplace band: top ~18vh, full width.
- Table: remaining height. Opponents sit around the far and side edges; the player sits at the bottom edge.
- Centre: stock deck (left of centre), wastepile on its beer mat (centre), pile-status plaque below the mat.
- Right rail (320px): chalkboard (room code, scores) above a collapsible chat panel.

**Tablet portrait and small laptop (768–1023px)**
- As desktop, but the right rail becomes a drawer opened from a brass tab on the right edge.

**Phone portrait (< 768px)**
- Fireplace band shrinks to ~10vh; flames remain visible.
- Opponents: a single compact row of seat plaques under the fire (name, presence dot, hand count, miniature upcards, downcard count).
- Centre: stock and wastepile, pile-status plaque.
- Player's upcards (over downcards) in a row above the hand.
- Hand: overlapping fan, horizontally scrollable when it exceeds the viewport.
- Action bar fixed at the bottom (Play / Pick up), above the safe-area inset.
- Chalkboard and chat live in a bottom sheet with two tabs.

**Seat positions** (clockwise from the player, player always at bottom):

| Players | Opponent positions |
|---|---|
| 2 | top-centre |
| 3 | top-left, top-right |
| 4 | left, top-centre, right |
| 5 | left, top-left, top-right, right |

On phones, opponents are ordered left-to-right in clockwise turn order.

`layoutSeats(playerCount, viewerSeatIndex, breakpoint)` in `src/ui/table/layoutSeats.ts` computes these positions (pure, unit-tested); `<TableScene />` places a seat in the grid area named by its slot. Breakpoints: phone < 768px, tablet 768–1023px, desktop ≥ 1024px. On phones `SeatPlaque` takes `compact`: name, presence dot (label in its title and for screen readers), hand and down counts on two lines, and overlapping miniature upcards.

---

## 3. Colour

### 3.1 Palette

| Family | Role | Steps |
|---|---|---|
| **Oak** | Table, panelling, frames, secondary buttons | 950 `#1C120B` · 900 `#2A1A10` · 800 `#3B2416` · 700 `#553420` · 600 `#74492B` · 550 `#835232` · 500 `#96643C` · 400 `#B5845A` · 300 `#CFA77F` |
| **Ember** | Fire, active turn, warnings, burn | 700 `#8E2F12` · 600 `#B4441E` · 500 `#D9622B` · 400 `#F08A3C` · 300 `#F7B267` · 200 `#FCD9A0` |
| **Brass** | Primary actions, selection, fittings | 700 `#6E5222` · 600 `#8C6A2F` · 500 `#B8913F` · 400 `#D4AF5F` · 300 `#E6CB8A` · 200 `#F1E2B8` |
| **Parchment** | Card stock, menus, dialogs, inputs | 50 `#FBF7EE` · 100 `#F6EEDD` · 200 `#EDE0C4` · 300 `#DFCBA4` · 400 `#C9B083` |
| **Stout** | Ink, black suits | 900 `#17120E` · 800 `#241C16` · 700 `#3A2F27` · 600 `#5A4C40` |
| **Claret** | Red suits, danger | 800 `#5E1519` · 700 `#7E1D22` · 600 `#A3262B` · 500 `#C23A3F` · 300 `#EFA49D` |
| **Racing green** | Card backs, success, online | 900 `#122A1F` · 800 `#1B3A2B` · 700 `#24503B` · 600 `#2F6A4D` · 400 `#6FA383` |
| **Chalkboard** | Scores, room code | slate-900 `#1E2326` · slate-800 `#2A3135` · chalk-100 `#ECEAE2` · chalk-300 `#C9C6BC` · chalk-yellow `#F3DE8A` · chalk-pink `#F2A7A0` |
| **Stone** | Fireplace surround only | 400 `#5E564D` · 500 `#4A433C` · 900 `#2B2622` (mortar) |

Rules:
- Components use **semantic** tokens (`--color-text-on-wood`), never primitives (`--oak-300`). Add a semantic token if one is missing.
- No pure black (`#000`) or pure white (`#FFF`) anywhere.
- Shadows are tinted oak (`rgb(28 18 11 / …)`), never grey.
- Colour is never the only signal: suits always show their symbol; turn state also shows a pointer and text; presence also shows a label on hover/focus.

### 3.2 Verified contrast pairs (WCAG 2.x relative luminance)

| Foreground | Background | Ratio | Use |
|---|---|---|---|
| parchment-100 | oak-700 | 9.58 | Text on table |
| parchment-100 | oak-800 | 12.55 | Text on wood panels |
| parchment-100 | oak-600 | 6.66 | Secondary button label |
| parchment-100 | oak-550 | 5.65 | Secondary button label, hover |
| oak-300 | oak-700 | 5.00 | Muted text on table |
| brass-400 | oak-700 | 5.32 | Accent text on table |
| stout-900 | parchment-50 | 17.39 | Card ink, black suits |
| stout-600 | parchment-100 | 7.16 | Muted text on paper |
| claret-600 | parchment-50 | 6.84 | Red suits |
| claret-600 | parchment-100 | 6.34 | Errors on paper |
| claret-300 | oak-800 | 7.22 | Errors on wood |
| green-700 | parchment-100 | 7.96 | Success on paper |
| green-400 | oak-800 | 5.00 | Success / online on wood |
| ember-400 | oak-800 | 5.80 | Warning / away on wood |
| stout-900 | brass-400 | 8.94 | Primary button label |
| stout-900 | ember-400 | 7.44 | Text on ember |
| parchment-50 | claret-600 | 6.84 | Danger button label |
| chalk-100 | slate-900 | 13.17 | Chalkboard text |
| chalk-yellow | slate-900 | 11.81 | Chalkboard highlight |
| chalk-pink | slate-900 | 8.17 | Chalkboard "shithead" mark |
| ember-300 | oak-800 | 7.94 | Focus ring (non-text, ≥ 3:1) |

Known weak pairs — **do not use for text**: stout-900 on brass-600 (3.73), claret-500 on oak-900 (3.17), parchment-100 on oak-500 (4.35).

Also verified: stout-600 on parchment-50 7.72 (power marks), claret-700 on parchment-200 7.70 (beer-mat lettering), parchment-50 on claret-500 4.95 (danger button hover, 18px semibold label), stout-900 on parchment-200 14.22 (your chat notes), stout-600 on parchment-200 6.32, brass-400 on oak-800 6.96 (banter chips), stout-700 on parchment-100 11.26 and on parchment-200 9.94 (switches and sliders on paper, non-text).

### 3.3 Component colour tokens

Semantic tokens added for the Session 4 components. Use these, not the primitives behind them.

| Token | Value | Use |
|---|---|---|
| `--color-card-back-border` | parchment-50 | Inner border of the card back |
| `--color-card-back-medallion` | green-900 | Oval behind the brass flame on the back |
| `--color-card-flourish` | brass-400 | Court-card corner curls, A♠ ring, back medallion and flame |
| `--color-card-power-mark` | stout-600 | Power glyphs under the index (7.72:1 on the card face) |
| `--color-court-frame-red` / `-black` | claret-700 / stout-800 | Double rule around court cards |
| `--color-beer-mat` / `--color-beer-mat-ring` | parchment-200 / claret-700 | Beer mat disc; rim and lettering |
| `--color-mat-wordmark` / `--color-text-on-mat` / `--color-mat-flame` | claret-700 / stout-900 / ember-500 | Home beer mat: "Shithead" (7.70:1), rim lettering (14.22:1), decorative flame |
| `--color-action-ember` / `--color-action-ember-hover` | ember-400 / ember-300 | Ember button; stout-900 label 7.44:1 / 10.20:1 |
| `--color-action-paper` / `--color-action-paper-hover` | parchment-200 / parchment-100 | Paper button; stout-900 label 14.22:1 / 16.11:1 |
| `--color-ember-highlight` | ember-200 | 1px top highlight on ember buttons |
| `--color-chip-on-wood` | oak-950 at 60% | Dark chip behind links and short text on the planks (Home): parchment-100 13.14:1, brass-400 7.29:1 over oak-600 |
| `--color-text-turn` | ember-400 | "{Name}'s round" on a seat plaque (5.80:1 on oak-800) |
| `--color-text-on-chalk-shithead` | chalk-pink | Shithead count and line in chalk (8.17:1) |
| `--color-text-on-danger` | parchment-50 | Danger button label |
| `--color-brass-highlight` | brass-200 at 70% | 1px top highlight on brass |
| `--color-brass-screw` | brass-600 | Screw dots at the ends of plaques |
| `--color-oak-highlight` | oak-400 | 1px top highlight on oak buttons and shelves |
| `--color-ink-line` | stout-700 | 2px rule under text inputs |
| `--color-scrim` | `rgb(12 7 4 / 0.6)` | Behind modals, drawers and sheets |
| `--color-modal-frame` | oak-800 | Oak frame around parchment dialogs |
| `--color-shadow-soft` | oak-950 at 40% | `drop-shadow()` under table objects (beer mat) |

Semantic tokens added for the Session 5 scene:

| Token | Value | Use |
|---|---|---|
| `--color-flame-core` / `-mid` / `-edge` | ember-200 / ember-400 / ember-600 | Flame particle gradient (canvas reads them at mount) and the static fire |
| `--color-ember-spark` | ember-300 | Rising embers |
| `--color-log` / `--color-log-crack` | oak-900 / ember-500 | Logs and their glowing cracks |
| `--color-firebox` | oak-950 | The dark opening behind the flames |
| `--color-stone` / `-dark` / `--color-mortar` | stone-400 / stone-500 / stone-900 | Fireplace surround |
| `--color-lintel` | oak-800 | Oak beam over the fire |
| `--color-wall-seam` / `--color-skirting` | `rgb(12 7 4 / 0.55)` / oak-900 | Wall panel seams; band where the wall meets the table |
| `--color-text-fire-count` | ember-400 | "12 in the fire", on an oak-800 chip (5.80:1) |
| `--color-pile-three-outline` | parchment-100 | Dashed outline round a 3 on the pile |

Semantic tokens added for Session 10 (chat and sound):

| Token | Value | Use |
|---|---|---|
| `--color-chat-note` / `--color-chat-note-own` | parchment-100 / parchment-200 | Others' chat notes; your own, right-aligned |
| `--color-chat-meta` | stout-600 | Sender's name on a note (7.16:1) |
| `--color-chip-outline` | brass-400 | Banter chip outline; the label is `--color-text-on-wood-accent` |
| `--color-badge` / `--color-text-on-badge` | ember-400 / stout-900 | Unread count bubble (7.44:1) |
| `--color-control-on-paper` | stout-700 | `accent-color` of switches and sliders in the sound popover |
| `--chat-log-height` / `-sheet` / `--chat-log-min-height` | 18rem / 38dvh / 8rem | Chat log in the tablet drawer, the phone sheet, and the floor of the desktop rail's filling log |
| `--popover-width`, `--control-size`, `--badge-size` | 18rem, 1.25rem, 1.25rem | Sound popover, its switch boxes (inside 44px rows), the unread bubble |
| `--z-popover` | 45 | Sound popover, above the chrome and below drawers |

Semantic tokens added for Session 11 (hardening):

| Token | Value | Use |
|---|---|---|
| `--color-banner-warning` / `--color-text-on-banner` | ember-400 / stout-900 | The connection-lost banner (7.44:1) |
| `--z-banner` | 80 | The connection-lost banner, above toasts |
| `--rules-width` | 48rem | The chalkboard on the Rules screen |
| `--fire-band-height-short` | 12dvh | The fire band on tablet and desktop screens no taller than 860px (1024×768), so side seats clear the seats above and the viewer's cards below |
| `--wordmark-max-size` | 13vw | Caps the pub-sign wordmark so "Shithead" stays on one line on narrow screens and at 200% text |
| `--home-mat-size` | min(19rem, 78vw) | The Home beer mat; `--home-mat-wordmark-size` (0.16 of it) and `--home-mat-flame-size` (0.7 of that) scale with it, so the wordmark never leaves the inner ring |
| `--home-mat-tilt` | −6deg | The Home beer mat's rotation |
| `--home-pair-min` | 9rem | Join and Practice sit side by side on Home until either would be narrower than this |
| `--letter-spacing-rim` | 0.24em | Capitals set round the Home beer mat |

---

## 4. Typography

| Role | Family (token) | Package | Usage |
|---|---|---|---|
| Display | Alfa Slab One (`--font-display`) | `@fontsource/alfa-slab-one` (400) | Wordmark, headings, winner banner, seat names |
| UI | Work Sans (`--font-ui`) | `@fontsource-variable/work-sans` | All body copy, buttons, labels, chat, room code, beer-mat rim lettering |
| Chalk | Caveat (`--font-chalk`) | `@fontsource/caveat` (400, 700) | Chalkboard scores and headings only |

Alfa Slab One has a single weight, so `body` sets `font-synthesis-weight: none`: a heading asking for 600 or 900 gets the one real weight, never a faked bolder one. Card indices and court letters are not set in either family: they are Fraunces 700 outlines baked into `src/ui/cards/glyphs.ts` (§8.1), so Fraunces stays a dev dependency for `scripts/generate-card-glyphs.mjs` only and ships no font file.

Scale: `--font-size-xs` (12px) to `--font-size-display` (44–80px, fluid), plus `--font-size-chalk` (20px, fixed) for chalkboard tables, which must fit the 320px rail. Rules:
- Body text is never below 16px (`--font-size-md`). 12–14px is for metadata only (timestamps, counts beside icons).
- Caveat only at ≥ 20px and only for short, non-critical text. The **room code** uses Work Sans Bold, uppercase, `--letter-spacing-caps`, in `--color-text-on-chalk-highlight`, because it must be read aloud and typed exactly.
- Headings: Alfa Slab One, `--line-height-tight`.
- Text carved into wood uses `--shadow-carved-text`; text engraved on brass uses `--shadow-engraved-text`.
- British English throughout.

**Wordmark on Home** (`MatSign`): "Shithead" in Alfa Slab One, `--color-mat-wordmark`, printed on a parchment beer mat (`--color-beer-mat`, two claret rings) tilted `--home-mat-tilt`, with a small ember hearth flame above it and "THE CARD GAME" / "PLAYED BY THE FIRE" set round the rim in Work Sans 900 capitals (`--color-text-on-mat`, `--letter-spacing-rim`, SVG `textPath`). The rim lettering is decorative (`aria-hidden`); the tagline is repeated as visually hidden text. Home sits on `--material-table`; its links and the name line sit on `--color-chip-on-wood` chips so they stay legible over the plank seams.

**Wordmark on a pub sign** (`PubSign`, styleguide): "Shithead" in Alfa Slab One, `--font-size-display`, brass gradient fill (`background: var(--material-brass); background-clip: text; color: transparent`) with a 1px oak-950 outline shadow, mounted on a hanging pub-sign board (oak-800, brass-500 brackets). Semantic tokens: `--color-sign-board`, `--color-sign-bracket`, `--color-wordmark-outline`.

---

## 5. Space, shape, elevation

- **Spacing:** 4px base, `--space-1` (4) to `--space-8` (64). Use only these steps.
- **Radii:** `--radius-sm` for inputs and chips, `--radius-md` for buttons and panels, `--radius-lg` for modals and sheets, `--radius-pill` for presence dots and badges. Card corners: `calc(<card width> * var(--card-radius-ratio))`.
- **Elevation:** `--shadow-card` (resting), `--shadow-card-lifted` (hover/selected/in flight), `--shadow-panel` (chrome), `--shadow-modal` (dialogs), `--shadow-inset-wood` (recessed trays, e.g. the rearrange tray).
- **Z-order:** use the `--z-*` scale only.
- **Borders:** `--border-hairline` (1px), `--border-rule` (2px: input ink line), `--border-frame` (10px: chalkboard frame).
- **Scene sizes:** `--fire-band-height` (18dvh) and `--fire-band-height-phone` (10dvh); `--hearth-width` (fluid, 10–30rem) and `--hearth-width-phone` (8.5rem); `--wall-panel-width` (180px); `--stone-tile` (one repeat of the stonework). Inside the scene, card widths are also capped by height (`--scene-card-w-hand|pile|table|opponent`) so the whole table fits one screen; `TableScene` re-points `--card-w-*` at them.
- **Component sizes:** `--button-min-height` (48px), `--icon-size-ui` (20px), `--icon-size-button` (24px), `--icon-stroke` (1.75), `--presence-dot` (10px), `--rail-width` (320px: right rail, drawer), `--modal-width` (32rem), `--toast-width` (24rem), `--sheet-max-height` (85dvh), `--beer-mat-size` (1.9 × pile card width).
- **Opacity:** `--opacity-disabled` (0.55) for disabled controls only.
- **Hit targets:** every interactive element is at least `--hit-min` (44px) in both dimensions; for overlapping hand cards the exposed strip plus the lift area must meet this.

---

## 6. Materials

| Material | Token | Recipe |
|---|---|---|
| Oak table | `--material-table` | Hearth glow + vignette + plank seams (every 140px) + three grain layers + `--color-table`. Overlay `--texture-noise` in a `::after` at `--opacity-noise-table` (0.08), `mix-blend-mode: overlay`. |
| Wall panelling | — | `--color-room` with vertical panel seams (`--color-wall-seam`, every `--wall-panel-width`), firelight that follows `--fire-intensity`, and a `--color-skirting` band at the table line. |
| Brass | `--material-brass` / `--material-brass-hover` | Vertical gradient brass-300 → 400 → 600; 1px inner highlight (`inset 0 1px 0 rgb(241 226 184 / 0.7)`); two 6px "screw" dots in brass-600 at the ends of wide plaques. |
| Parchment | `--material-paper` | Parchment-100 with a soft top highlight; overlay noise at 0.05, `multiply`. Slightly irregular edge via `clip-path` polygon on chat notes only. |
| Chalkboard | `--material-chalkboard` | Slate-900 with two eraser smudges; 10px oak-600 frame with `--shadow-inset-wood`. Chalk text has `text-shadow: 0 0 1px rgb(236 234 226 / 0.4)`. |
| Beer mat | — | Circle, parchment-200, 6px claret-700 ring, "SHITHEAD · THE SNUG" set on the rim in display-font small caps (SVG `textPath`), rotated −8°. Sits under the wastepile; visible when the pile is empty. |
| Stone (fireplace) | — | Irregular blocks from layered `radial-gradient`s in `#4A433C`/`#5E564D`, mortar in `#2B2622`. Lintel: a single oak-800 beam. |

---

## 7. The fire

The fireplace is a component (`<Hearth />`), rendered on `<canvas>` with a CSS fallback.

- **Flames:** 40–60 particles rising from a log bed, each a radial gradient from ember-200 (core) through ember-400 to transparent ember-600, additive blending (`globalCompositeOperation = 'lighter'`), lifetimes 0.6–1.2 s, horizontal sway via sine noise.
- **Logs:** two oak-900 rounded rectangles with ember-500 glowing cracks.
- **Embers:** 4–8 small ember-300 dots drifting upward, fading.
- **Glow coupling:** each frame sets `--fire-intensity` on `document.documentElement` to `base + flicker`, where flicker is smoothed noise of ±0.06 over 2–4 s. The table glow therefore breathes with the fire.
- **Burn flare:** `flare()` raises base intensity to 1.6 for 200ms and eases back to 1 over 500ms; particle count and size double during the flare.
- **Performance:** cap at 30 fps; pause when `document.visibilityState === 'hidden'`; render at `devicePixelRatio` up to 2.
- **Reduced motion:** no canvas animation. Render a static flame (CSS layered gradients) and keep `--fire-intensity` at 1. The burn becomes a 200ms glow pulse only.

**Implementation** (`src/ui/hearth/`): `fire.ts` is the simulation (50 flames, 6 embers at idle; one pre-rendered gradient sprite drawn per particle). During a flare, as particle count and size double, each particle's alpha is divided by `1 + 4 × flare`: additive blending would otherwise saturate the firebox to white, and the flare should read as a brighter orange fire. `<Hearth />` runs it at ≤ 30 fps, pauses when the tab is hidden or the fire is scrolled off-screen, and writes `--fire-intensity` each frame. Burns call `flare()` from `hearthStore.ts`, which also tells the motion layer where the firebox is. The flare timing is `--dur-flare-hold` (200ms) + `--dur-flare-fade` (500ms); under reduced motion these collapse to a 200ms pulse of `--glow-flare`. `<Hearth measure />` records each frame as a `hearth-frame` performance measure (the styleguide's `?hearthPerf`), which the performance test keeps under 4ms.

---

## 8. Cards

### 8.1 Anatomy

Proportion 5:7 (`--card-aspect`). Card face: `--color-card-face` with a 1px `--color-card-edge` border and `--shadow-card`.

- **Indices:** rank in Fraunces 700 (SOFT 0, WONK 0), drawn as outlines baked from the font by `scripts/generate-card-glyphs.mjs` (`src/ui/cards/glyphs.ts`) rather than SVG `<text>`, so cards render identically everywhere and hold no text that disagrees with their accessible name; suit symbol beneath, top-left; repeated bottom-right rotated 180°. Index height ≈ 22% of card height so it stays legible in a fan.
- **Ranks shown:** `2 3 4 5 6 7 8 9 10 J Q K A`.
- **Number cards (2–10):** standard pip layouts in SVG.
- **Court cards (J, Q, K):** a framed panel (claret-700 or stout-800 double rule, brass-400 corner flourishes) containing a large Fraunces letter and a small emblem: J = tankard, Q = rose, K = crown. No figurative portraits.
- **Aces:** one large central pip; the A♠ pip is ornamented with a brass ring.
- **Suits:** ♠ ♣ in `--color-suit-black`, ♥ ♦ in `--color-suit-red`, drawn as SVG paths (not font glyphs) for consistent rendering.
- **Power marks:** 2, 3, 7 and 10 carry a small glyph under the top-left index so their rule is recognisable at a glance: 2 = circular arrow (reset), 3 = dashed circle (invisible), 7 = down chevron (7 or lower), 10 = flame (burn). Glyphs in `--color-text-on-paper-muted`, 40% of index width.

### 8.2 Card back

Racing-green field (`--color-card-back`) with a brass-400 diamond lattice at 30% opacity, a 4% parchment-50 inner border, and a central oval medallion: a small brass hearth flame. The same back is used for the stock, downcards and opponents' hidden hand indicators.

### 8.3 Sizes

| Context | Token |
|---|---|
| Player hand | `--card-w-hand` (56–104px) |
| Wastepile | `--card-w-pile` (64–112px) |
| Player up/down cards | `--card-w-table` (44–84px) |
| Opponent up/down cards | `--card-w-opponent` (28–56px) |

Hand cards overlap with `margin-inline-start: var(--card-fan-overlap)` (a `--card-fan-ratio` of 0.38 of the card width) and a gentle arc (±2° per card from centre, max ±12°). When the hand outgrows its row the fan tightens, but never below `--card-fan-min-visible` (0.4) of each card showing; on phones the hand then scrolls sideways.

### 8.4 States

| State | Treatment |
|---|---|
| Resting | `--shadow-card` |
| Hover / focus (pointer) | translateY(`--card-lift-hover`), `--shadow-card-lifted`, `--dur-fast` |
| Playable (your turn) | `--glow-playable` under the card |
| Unplayable (your turn) | `filter: saturate(0.6) brightness(0.75)`; still focusable; `aria-disabled="true"` |
| Selected | translateY(`--card-lift-selected`), `--glow-select` |
| Face down | Card back |
| Downcard reveal | 3D `rotateY` flip, `--dur-slow`, `--ease-out`; on failure the card shakes (±4px, 3 cycles) before the pickup animation |

### 8.5 The wastepile

- Shows the top 4 cards, each offset and rotated by a stable pseudo-random amount (±6°, seeded from the card id) so the pile looks thrown, not stacked.
- A 3 is thrown askew — turned a further 22deg and shifted aside by 38% of its width — with a dashed parchment outline, so the card it sits on stays readable: "this card does not count".
- **Pile-status plaque** (brass, under the beer mat) states the rule in words, always:
  - "Anything goes" — empty pile, or only 3s / a 2 as the effective top
  - "Beat 9" — normal
  - "7 or lower" — effective top is a 7
  - When one or more 3s hide the effective card, append "(under the 3)": "Beat 9 (under the 3)", "7 or lower (under the 3)"
- Burned-card count shown as a small ember-glow counter beside the fireplace: "12 in the fire".
- Stock shows a squared deck with depth proportional to cards remaining (one layer per 8 cards, up to 6, offset by `--stock-depth-step`) and a count, "34 in the stock"; when empty it reads "Last orders — stock's dry".
- **Implementation:** `pileScatter(card)` (`src/ui/table/pileScatter.ts`) hashes the card code to three values in [−1, 1]; CSS multiplies them by `--pile-scatter-rotate` (6deg) and `--pile-scatter-offset`. A 3 adds `--pile-three-rotate` and `--pile-three-offset` to its scatter and uses `--color-pile-three-outline`. The beer mat is `--beer-mat-ratio` (1.9) pile-card widths across.

---

## 9. Components

All components consume semantic tokens and expose no colour props.

| Component | Material | Notes |
|---|---|---|
| `Button` — primary | Brass | Label stout-900, Work Sans 600, `--font-size-lg`, min height 48px. Hover `--material-brass-hover`; pressed translateY(1px) and inset shadow. |
| `Button` — secondary | Oak-600 | Label parchment-100. Hover oak-550. 1px oak-400 top highlight. |
| `Button` — danger | Claret-600 | Label parchment-50. Used only for Leave room / End game. |
| `Button` — ghost | Transparent | Brass-400 label, underline on hover. Tertiary actions. |
| `Button` — ember | Ember-400 | Label stout-900, Work Sans 700; 1px ember-200 top highlight. Hover ember-300. Home's lead action (Start a table) and Join. |
| `Button` — paper | Parchment-200 | Label stout-900, Work Sans 700. Hover parchment-100. Home's Join a table and Practice, beside the ember button. |
| `IconButton` | Brass disc | 44px circle; `aria-label` required. Icons from `lucide-react`, 1.75 stroke. |
| `TextInput` | Parchment | Stout-900 text, 2px stout-700 bottom rule ("ink line"), focus ring. Labels always visible above, never placeholder-only. |
| `RoomCode` | Chalkboard | 4 letters, Work Sans Bold, chalk-yellow, letter-spaced; Copy-link icon button. |
| `SeatPlaque` | Brass on oak | Name (Alfa Slab One), presence dot + label, counts: hand n / down n; the hand as a fan of miniature card backs, one per card (`--seat-hand-card-ratio` of an opponent card, `--seat-hand-fan-step` between cards, `--seat-hand-fan-overlap` hidden), capped at 10 (6 on the phone) with "+n" for the rest; miniature upcards. Active turn: `--glow-turn` and an ember pointer chevron towards the table centre. Bot: brass "Bot" badge. Disconnected: dimmed with "Stepped outside" and a 60s ring timer; on takeover: "The landlord's playing for {Name}". |
| `PileStatus` | Brass plaque | Copy per §8.5. `aria-live="polite"`. |
| `ActionBar` | Oak shelf | **Play** (primary; disabled until a legal selection) and **Pick up** (secondary; disabled when the pile is empty). Shows the selection summary: "Play 2 × 9". |
| `RearrangeTray` | Recessed oak (`--shadow-inset-wood`) | Hand and upcards side by side; tap a hand card then an upcard to swap; drag on pointer devices. **Ready** button; list of who is ready. |
| `Chalkboard` | Chalkboard | Room code, then scores table in Caveat: wins, "shithead" count (chalk-pink), games. |
| `ChatPanel` | Parchment notes on oak | Messages as small paper notes; own messages right-aligned on parchment-200. Banter chips (brass outline) above the input. 200-character limit with counter. Plain text only. Follows new messages unless you have scrolled up (then a "New messages" button). Desktop: collapsible in the rail, filling its height; tablet: in the drawer; phone: the sheet's Chat tab. An ember unread badge sits on the folded heading, the drawer tab, the sheet button and the Chat tab. |
| `Toast` | Parchment slip | Top-centre on desktop, below fireplace on phones; 4s; never the sole carrier of game-critical info. |
| `Modal` | Parchment card in oak frame | Focus-trapped; Escape closes when dismissible; `--shadow-modal`, `--radius-lg`. |
| `WinnerSign` | Hanging pub sign | Swings in (rotate −6° → 0 with `--ease-settle`): "{Name} wins!" Under it, on chalk: "Shithead: {Name} ({n} cards)". Buttons: **Rematch** (host), **Leave**. |
| `ConnectionBanner` | Ember strip | Across the top, below the notch, while the database connection is down: "Lost the connection. Trying again…" (stout-900 on ember-400). An assertive live region; clears itself when the connection returns. Live tables only. |
| `SoundToggle` | Brass icon button | Opens popover: master ("Sound", the mute), effects, ambience ("Fire and room"), each a switch + slider. Shows a crossed speaker when muted. Escape or a click outside closes it. Top left on the table (beside Leave), top right on Home. |
| `Drawer` / `BottomSheet` | Oak panel | Tablet drawer from the right; phone bottom sheet with tabs (Scores, Chat). Drag handle and close button. |

---

## 10. Iconography

`lucide-react`, stroke width 1.75, size 20px (UI) or 24px (icon buttons), colour inherited. Suits, power marks, tankard, rose, crown and hearth-flame emblems are custom SVGs in `src/ui/icons/`, drawn on a 24px grid with 1.75px strokes or solid fills to match.

---

## 11. Motion

| Event | Animation | Duration / easing |
|---|---|---|
| Deal | Cards slide from stock to each seat in turn | `--dur-base` each, `--dur-deal-stagger` between, `--ease-out` |
| Play | Card(s) arc from source to pile, land with a slight settle | `--dur-slow`, `--ease-settle` |
| Draw | Card slides from stock to hand | `--dur-base`, `--ease-out` |
| Pickup | Pile sweeps to the picker's seat as a bundle | `--dur-slow`, `--ease-in-out` |
| Burn | Pile arcs up into the fire; fire flare; embers | `--dur-burn`, `--ease-toss` |
| Downcard flip | 3D flip | `--dur-slow`, `--ease-out` |
| Turn change | Turn glow cross-fades between plaques | `--dur-base` |
| Winner | Sign swings in | `--dur-swing` (600ms), `--ease-settle` |
| Idle | Fire flicker only | continuous, see §7 |

Rules:
- Animate `transform` and `opacity` only (plus `--fire-intensity`).
- Game state updates are applied immediately; animation is presentational and must never block input for longer than its duration.
- `prefers-reduced-motion: reduce`: tokens collapse durations (see `tokens.css`); components replace arcs and flips with cross-fades, disable particles and flicker, and keep the swing-in as a fade.

**Motion layer** (`src/ui/motion/`): every card carries `data-motion-key` — its card code, or a slot name such as `down:0:1` for a face-down card — so it keeps its identity whichever part of the tree renders it. `<TableScene cue={…} />` measures every keyed card after each commit; when a new `MotionCue` arrives (deal, play, draw, pickup, burn, flip) it FLIPs cards from their old positions with the Web Animations API, animating the individual `translate`, `scale` and `rotate` properties (never `transform`, which the pile scatter and selection lift own). Cards that left the table become ghosts in a `pointer-events: none` layer at `--z-flight`; a burn flies them to the hearth and calls `flare()`. A newer cue finishes the old one at once, so motion never blocks input. Containers mark where a card is with `data-zone` (`hand`, `up`, `down`, `pile`) and seats with `data-seat-anchor`. Tokens: `--motion-arc-lift` (how high a played card arcs), `--motion-shake` (±4px failed-downcard shake, 3 cycles), `--dur-flare-hold`, `--dur-flare-fade`.

---

## 12. Sound

All sounds are synthesised with the Web Audio API (`src/audio/`). Nothing plays until the first user gesture.

| Sound | Trigger | Recipe |
|---|---|---|
| Card snap | Card lands on pile | 30ms white-noise burst → bandpass 2.2kHz (Q 1.2) → fast exponential decay; ±8% random pitch |
| Card slide | Draw / deal | 120ms noise → lowpass sweep 4kHz → 1kHz, soft attack |
| Riffle | Pickup | 8–14 card-snap clicks at 20–35ms random intervals, decreasing gain |
| Flip | Downcard reveal | Two snaps 60ms apart, second brighter |
| Burn | 10 / quartet | 600ms noise whoosh (bandpass sweep 300Hz → 1.8kHz) + 10 crackle pops over 800ms |
| Turn chime | Becomes your turn | Two soft sine notes (E5, B5), 80ms attack, 400ms decay, low gain — a glass "clink" |
| Win | Game over | Three ascending sine/triangle notes (C5, E5, G5) with a short reverb tail (convolver with generated impulse) |
| Fire ambience | Toggle | Brown noise → lowpass 400Hz at low gain, plus random crackles (short bandpassed bursts every 80–600ms) |
| Room tone | Toggle (with ambience) | Pink noise → bandpass 200–800Hz, slow 0.07Hz gain LFO — a distant murmur |

Defaults: master 80%, effects on (70%), ambience **off** (50% when switched on). Settings persist in `localStorage` (`shithead.sound`). All sound respects the mute toggle immediately.

**Implementation** (`src/audio/`): `AudioEngine` owns the one `AudioContext`, created (or resumed) by `installGestureUnlock` on the first trusted `pointerdown`, `pointerup`, `keydown` or `touchend`; before that, `play()` does nothing. Its graph is effects and ambience gains into a master gain; `setLevels()` sets all three at once with `setValueAtTime`, so the mute is immediate. The master switch is the mute; switching it off also stops the ambience loop. `soundsFor(prev, next, viewer)` in `mapper.ts` turns each `state.last` change into sound names (play → snap, from a downcard → flip; burn; cards drawn → slide; pickup → riffle; failed downcard → flip + riffle; your own swap → slide; your turn arriving → chime; game over → win), 120ms apart. The Table screen plays them for local and live games alike. `src/screens/sound.ts` connects the settings store to the engine; `src/audio` imports only engine types. Sound is not affected by `prefers-reduced-motion`.

---

## 13. Voice and copy

Warm, wry, brief — the tone of a good landlord. British English. The game's name is the only profanity in the interface.

| Situation | Copy |
|---|---|
| Your turn | "Your round" |
| Someone else's turn | "{Name}'s round" |
| Must pick up | "Nothing to play — pick up the pile" |
| Burn | "Into the fire!" |
| Quartet burn | "Four of a kind — into the fire!" |
| Stock empty | "Last orders — stock's dry" |
| Stock count | "{n} in the stock" |
| Burned count | "{n} in the fire" |
| Failed downcard | "{Name} turned a {card}. Pick up!" |
| Disconnected | "{Name} stepped outside" |
| Bot takeover | "The landlord's playing for {Name}" |
| Rejoin | "{Name}'s back at the table" |
| Rearrange phase | "Set out your table cards" |
| Winner | "{Name} wins!" |
| Most cards | "Shithead: {Name}" |
| Empty lobby | "Pull up a chair — share the code below" |
| Error (network) | "Lost the connection. Trying again…" |
| Room not found | "Wrong table" — "There’s no table with that code. Check the letters and try again." |
| Table full | "Table’s full" — "Five’s the limit at this table. Try again when a chair comes free." |
| Game in progress | "Game in progress" — "There’s a game on at that table. Pull up a chair between rounds." |
| Bad room code | "Room codes are four letters, like KTRB." |
| Missing name | "The landlord needs a name for the slate." |
| 404 | "Wrong door" — "There’s no table here." |
| No Firebase project | "The pub’s not open yet" — "Live tables need a Firebase project, and this copy of the game hasn’t been given one. The house bots are always up for a game, though." |
| Page titles | "{Page} · Shithead" ("House rules · Shithead", "Table KTRB · Shithead"); Home is just "Shithead" |

Chat banter presets: "Cheers!", "Your round", "Nice burn", "Ouch", "Last orders!", "Don't be the shithead", "Well played", "Hurry up, the fire's dying".

---

## 14. Accessibility

Target: **WCAG 2.2 AA**.

- **Contrast:** use only pairs from §3.2 for text.
- **Keyboard:** every action is reachable. In the hand: ←/→ move focus, Space toggles selection, Enter plays the selection, `P` picks up, `R` reads the pile status aloud via the live region. Focus order: hand → action bar → upcards (when active) → downcards (when active) → chrome.
- **Focus:** `--focus-ring` (dual ring) on every focusable element; never `outline: none` without it.
- **Screen readers:** cards are buttons with labels such as "Nine of hearts, playable" or "Face-down card 2 of 3". A polite live region announces each move: "Sam played two nines", "Into the fire", "Alex picked up 7 cards", "Your round. Beat nine."
- **Colour independence:** suit symbols always shown; turn shown by glow **and** pointer **and** text; presence by dot **and** label.
- **Motion:** honour `prefers-reduced-motion` (§11). Provide no flashing above 3 Hz; the fire flicker is a slow luminance change, not a flash.
- **Zoom:** layout survives 200% text zoom; at 400% zoom (320 CSS px) the phone layout applies. Centred panel screens use a `minmax(0, 1fr)` grid column so large text wraps instead of widening the page.
- **Page titles:** every route sets `document.title` with `useDocumentTitle` (`src/ui/meta/`).
- **Rules:** `/rules` retells README "House rules" on a chalkboard, one section per README heading (a unit test keeps them in step); the table's menu opens the same copy in a drawer.
- **Safe areas:** screens pad with `max(<space token>, env(safe-area-inset-*))` on every edge, so nothing sits under the notch or the home bar (`viewport-fit=cover` is set).
- **Checks:** `e2e/a11y/` runs axe on every screen and state, a keyboard-only practice game, the live-region wording and the zoom layouts; `e2e/responsive/` screenshots every screen at 375×812, 768×1024, 1024×768 and 1440×900.
- **Touch:** targets ≥ 44px; no hover-only affordances.

---

## 15. Implementation conventions

- In `src/main.tsx`, import the font stylesheets, then `src/styles/tokens.css`, then `src/styles/global.css` (reset, base typography, `:focus-visible`). Import each once.
- Styles are CSS Modules co-located with components (`Button.module.css`). No CSS-in-JS runtime, no Tailwind.
- One theme only; there is no light/dark switch. `color-scheme: dark` is set on `:root`.
- Never hard-code a colour, size, duration or shadow in a component; add a token if one is missing and document it here.
- A `/styleguide` route renders every token and component in every state; it is the visual regression baseline (Playwright screenshots, one per section, in `e2e/visual/`). Components take an `appearance` or `inline` prop only so the styleguide can show hover, pressed and overlay states statically.
- Card faces, backs and icons live in `src/ui/cards/` and `src/ui/icons/`; ranks are regenerated with `node scripts/generate-card-glyphs.mjs` if the Fraunces package changes.
