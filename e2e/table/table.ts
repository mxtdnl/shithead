import { expect, type Page } from '@playwright/test';
import { cardName, type Card, type GameState, type Move, type SeatId } from '../../src/engine';
import { chooseMove } from './strategy';

/** The snapshot the dev table exposes on window.__devTable. */
export interface Snap {
  state: GameState;
  viewerSeat: SeatId;
  seats: Partial<Record<SeatId, { name: string }>>;
}

declare global {
  interface Window {
    __devTable?: {
      driver: { submit(move: Move): Promise<{ ok: boolean }> };
      snapshot(): unknown;
    };
  }
}

/** Seed 149 with three players reaches every state quickly with chooseMove (see strategy.ts). */
export const SEED = 149;

export async function openTable(
  page: Page,
  opts: { seed?: number; players?: number; reducedMotion?: boolean; query?: string } = {},
) {
  if (opts.reducedMotion !== false) await page.emulateMedia({ reducedMotion: 'reduce' });
  const q = new URLSearchParams({
    seed: String(opts.seed ?? SEED),
    players: String(opts.players ?? 3),
  });
  await page.goto(`/dev/table?${q}${opts.query ?? ''}`);
  await expect(page.getByRole('region', { name: 'The table' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

export function snapshot(page: Page): Promise<Snap> {
  return page.evaluate(() => {
    const t = window.__devTable;
    if (!t) throw new Error('No dev table');
    return JSON.parse(JSON.stringify(t.snapshot())) as Snap;
  });
}

/** Waits until the game has moved past `version`. */
export async function waitForVersion(page: Page, version: number) {
  await expect.poll(async () => (await snapshot(page)).state.version).toBeGreaterThan(version);
}

/** Submits a move straight to the driver (for setting up a scene quickly). */
export async function submitDirect(page: Page, move: Move) {
  const result = await page.evaluate(async (m) => {
    const t = window.__devTable;
    if (!t) throw new Error('No dev table');
    return t.driver.submit(m);
  }, move);
  expect(result.ok, JSON.stringify(result)).toBe(true);
}

/** Every seat presses Ready through the tray (the dev table follows the turn). */
export async function readyAll(page: Page) {
  for (;;) {
    const snap = await snapshot(page);
    if (snap.state.phase !== 'rearrange') return;
    const ready = page.getByRole('button', { name: 'Ready', exact: true });
    await ready.click();
    await waitForVersion(page, snap.state.version);
  }
}

/** Ready everyone straight through the driver. */
export async function readyAllDirect(page: Page) {
  const snap = await snapshot(page);
  for (const seat of snap.state.order) {
    if (!snap.state.players[seat].ready) await submitDirect(page, { type: 'ready', seat });
  }
  await expect.poll(async () => (await snapshot(page)).state.phase).toBe('play');
}

/**
 * Plays chooseMove for whoever's turn it is, straight through the driver,
 * until `until` holds (checked before each move). Fails after `max` moves.
 */
export async function advance(page: Page, until: (s: GameState) => boolean, max = 200) {
  for (let i = 0; i < max; i++) {
    const { state } = await snapshot(page);
    if (until(state)) return state;
    if (state.phase !== 'play') throw new Error(`Game ended before the condition (${state.phase})`);
    await submitDirect(page, chooseMove(state));
  }
  throw new Error(`Condition not met in ${max} moves`);
}

/** Waits for the table to show the viewer in the seat whose turn it is. */
export async function viewerOnTurn(page: Page) {
  await expect
    .poll(async () => {
      const s = await snapshot(page);
      return s.state.phase !== 'play' || s.viewerSeat === s.state.turn;
    })
    .toBe(true);
}

/** The viewer's card button for a card code. */
export function cardButton(page: Page, card: Card) {
  return page.locator('[data-slot="bottom"]').locator(`button[data-motion-key="${card}"]`);
}

/** Card label as screen readers hear it, e.g. "Nine of hearts". */
export const nameOf = (card: Card) => cardName(card);

/** Makes `move` through the UI: taps cards then Play, Pick up, or a downcard. */
export async function playThroughUi(page: Page, move: Move) {
  await viewerOnTurn(page);
  const before = (await snapshot(page)).state.version;
  if (move.type === 'play') {
    for (const card of move.cards) await cardButton(page, card).click();
    await page
      .getByRole('group', { name: 'Actions' })
      .getByRole('button', { name: /^Play/ })
      .click();
  } else if (move.type === 'pickup') {
    await page.getByRole('button', { name: 'Pick up', exact: true }).click();
  } else if (move.type === 'playDown') {
    await page
      .getByRole('button', { name: new RegExp(`^Face-down card ${move.slot + 1} of 3`) })
      .click();
  } else {
    throw new Error(`playThroughUi: ${move.type} is not a play move`);
  }
  await waitForVersion(page, before);
}

/** The live region's latest announcement. */
export function announcement(page: Page) {
  return page.locator('[data-announcement]');
}
