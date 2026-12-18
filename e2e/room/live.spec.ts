import { expect, test, type Page } from '@playwright/test';
import type { GameState, Move, SeatId } from '../../src/engine';
import { chooseMove } from '../table/strategy';
import { cardButton } from '../table/table';
import { closeAll, deal, newPlayer, openTable, plaque, type Player } from './helpers';

/*
 * Live multiplayer against the emulators (BUILD_PLAN.md §5, Session 9). Each browser context
 * is a separate anonymous player. Emulator builds honour ?seed= (deals), ?think= (bot think
 * time) and ?takeoverMs= (the wait before the landlord steps in).
 */

interface Snap {
  state: GameState;
  viewerSeat: SeatId;
  seats: Partial<Record<SeatId, { name: string; presence: string; controller: string }>>;
}

declare global {
  interface Window {
    __room?: { driver: { value: unknown } };
  }
}

async function snapshot(page: Page): Promise<Snap | null> {
  return page.evaluate(() => {
    const value = window.__room?.driver.value;
    return value ? (JSON.parse(JSON.stringify(value)) as Snap) : null;
  });
}

async function snap(page: Page): Promise<Snap> {
  const s = await snapshot(page);
  if (!s) throw new Error('No live table');
  return s;
}

async function readyAll(players: Player[]) {
  for (const { page } of players) {
    await page.getByRole('button', { name: 'Ready', exact: true }).click();
  }
  for (const { page } of players) {
    await expect.poll(async () => (await snap(page)).state.phase).not.toBe('rearrange');
  }
}

/**
 * Makes `move` through the UI, then waits for the game to move on. Cards are chosen with the
 * keyboard (focus, Space): a big hand fans its cards over one another, hiding their centres
 * from a pointer.
 */
async function playThroughUi(page: Page, move: Move, version: number) {
  if (move.type === 'play') {
    for (const card of move.cards) await cardButton(page, card).press('Space');
    await page
      .getByRole('group', { name: 'Actions' })
      .getByRole('button', { name: /^Play/ })
      .click();
  } else if (move.type === 'pickup') {
    await page.getByRole('button', { name: 'Pick up', exact: true }).click();
  } else if (move.type === 'playDown') {
    await page
      .getByRole('button', { name: new RegExp(`^Face-down card ${move.slot + 1} of 3`) })
      .press('Enter');
  } else {
    throw new Error(`Not a play move: ${move.type}`);
  }
  await expect.poll(async () => (await snap(page)).state.version).toBeGreaterThan(version);
}

/**
 * Plays the humans' turns through their own pages until `stop` says so (default: a winner).
 * Seats with no page here (bots, or the landlord standing in) play themselves.
 */
async function playOn(
  players: Player[],
  stop: (s: Snap) => boolean = (s) => s.state.phase === 'finished',
  maxMoves = 600,
): Promise<Snap> {
  const seatOf = new Map<SeatId, Page>();
  for (const { page } of players) seatOf.set((await snap(page)).viewerSeat, page);
  const watcher = (players[0] as Player).page;
  for (let i = 0; i < maxMoves; i++) {
    const s = await snap(watcher);
    if (stop(s) || s.state.phase === 'finished') return s;
    const page = seatOf.get(s.state.turn);
    const controller = s.seats[s.state.turn]?.controller;
    if (!page || controller === 'bot') {
      await expect
        .poll(async () => (await snap(watcher)).state.version)
        .toBeGreaterThan(s.state.version);
      continue;
    }
    // Wait for that player's own view to catch up, then play the move through their UI.
    await expect.poll(async () => (await snap(page)).state.version).toBe(s.state.version);
    await playThroughUi(page, chooseMove(s.state, s.state.turn), s.state.version);
  }
  throw new Error(`Still playing after ${maxMoves} moves`);
}

test.describe('Live tables', () => {
  test('two players play to a winner, the slate records it, and the rematch starts with the Shithead', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
    const [a, b] = players as [Player, Player];
    await openTable(players, 'seed=11');
    await deal(players);

    // Rearranging over the network: everyone sees who is ready.
    await a.page.getByRole('button', { name: 'Ready', exact: true }).click();
    await expect(a.page.getByRole('button', { name: 'Ready — waiting' })).toBeDisabled();
    await expect
      .poll(async () => (await snap(b.page)).state.players[(await snap(a.page)).viewerSeat].ready)
      .toBe(true);
    await b.page.getByRole('button', { name: 'Ready', exact: true }).click();
    await expect.poll(async () => (await snap(a.page)).state.phase).toBe('play');

    const end = await playOn(players);
    const winner = end.state.winner as SeatId;
    const winnerName = end.seats[winner]?.name ?? '';
    for (const { page } of players) {
      const sign = page.getByRole('group', { name: 'Game over' });
      await expect(sign.getByRole('heading', { name: `${winnerName} wins!` })).toBeVisible();
      await expect(sign.getByText(/^Shithead: /)).toBeVisible();
    }
    // Only the host may call a rematch.
    await expect(
      b.page.getByRole('group', { name: 'Game over' }).getByRole('button', { name: 'Rematch' }),
    ).toHaveCount(0);

    // The scoreboard on the chalkboard (desktop right rail).
    const board = a.page.getByRole('region', { name: /^Chalkboard for table/ });
    const loserName = winnerName === 'Alice' ? 'Bob' : 'Alice';
    await expect(board.getByRole('row', { name: `${winnerName} 1 0 1` })).toBeVisible();
    await expect(board.getByRole('row', { name: `${loserName} 0 1 1` })).toBeVisible();

    // Rematch: the previous Shithead (the one left holding cards) goes first.
    const loser = end.state.order.find((s) => s !== winner) as SeatId;
    await a.page
      .getByRole('group', { name: 'Game over' })
      .getByRole('button', { name: 'Rematch' })
      .click();
    for (const { page } of players) {
      await expect(page.getByRole('group', { name: 'Game over' })).toBeHidden();
      await expect(page.getByText('Set out your table cards').first()).toBeVisible();
      await expect
        .poll(async () => {
          const s = await snap(page);
          return [s.state.version, s.state.phase, s.state.firstSeat];
        })
        .toEqual([1, 'rearrange', loser]);
    }
    await readyAll(players);
    expect((await snap(a.page)).state.turn).toBe(loser);
    await closeAll(players);
  });

  test('two players and a bot play to a winner', async ({ browser }) => {
    test.setTimeout(240_000);
    const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
    const [a] = players as [Player, Player];
    await openTable(players, 'seed=5&think=0', 1);
    await deal(players);
    const start = await snap(a.page);
    expect(start.state.order).toHaveLength(3);
    // The bot sat down ready.
    const botSeat = start.state.order.find((s) => start.seats[s]?.name === 'Landlord') as SeatId;
    expect(start.state.players[botSeat].ready).toBe(true);
    await expect(plaque(a.page, 'Landlord').getByText('Bot', { exact: true })).toBeVisible();

    await readyAll(players);
    const end = await playOn(players);
    expect(end.state.winner).not.toBeNull();
    for (const { page } of players) {
      await expect(page.getByRole('group', { name: 'Game over' })).toBeVisible();
    }
    await closeAll(players);
  });

  test('a player who drops out is covered by the landlord, then reclaims the seat', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
    const [a, b] = players as [Player, Player];
    await openTable(players, 'seed=3&think=0&takeoverMs=2000');
    await deal(players);
    await readyAll(players);
    const bobSeat = (await snap(b.page)).viewerSeat;

    // Bob's connection goes.
    await b.ctx.setOffline(true);
    const bob = plaque(a.page, 'Bob');
    await expect(bob).toHaveAttribute('data-presence', 'away', { timeout: 15_000 });
    await expect(bob.getByText('Stepped outside')).toBeVisible();
    await expect(bob.getByText(/seconds before the landlord steps in$/)).toBeAttached();

    // Two seconds later the landlord takes his seat.
    await expect(bob).toHaveAttribute('data-presence', 'takeover', { timeout: 10_000 });
    await expect(bob.getByText("The landlord's playing for Bob")).toBeVisible();

    // The game goes on: Alice plays her turns, the landlord plays Bob's.
    const before = (await snap(a.page)).state.version;
    const moved = await playOn([a], (s) => {
      const last = s.state.last;
      return (
        s.state.version > before + 1 &&
        !!last &&
        last.type !== 'start' &&
        last.seat === bobSeat &&
        last.type !== 'ready'
      );
    });
    expect(moved.state.version).toBeGreaterThan(before);

    // Bob comes back and takes his seat again.
    await b.ctx.setOffline(false);
    await expect(bob).toHaveAttribute('data-presence', 'online', { timeout: 30_000 });
    await expect(a.page.getByText("Bob's back at the table").first()).toBeAttached();
    await expect.poll(async () => (await snap(b.page)).seats[bobSeat]?.controller).toBe('self');
    await closeAll(players);
  });

  test('reloading mid-game resumes the seat and the game', async ({ browser }) => {
    test.setTimeout(120_000);
    const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
    const [, b] = players as [Player, Player];
    const code = await openTable(players, 'seed=8');
    await deal(players);
    await readyAll(players);
    await playOn(players, (s) => s.state.version >= 6);

    const before = await snap(b.page);
    await b.page.reload();
    await expect(b.page).toHaveURL(new RegExp(`/room/${code}`));
    await expect(b.page.getByRole('region', { name: 'The table' })).toBeVisible();
    await expect
      .poll(async () => (await snapshot(b.page))?.state.version)
      .toBe(before.state.version);
    const after = await snap(b.page);
    expect(after.viewerSeat).toBe(before.viewerSeat);
    expect(after.state.players[after.viewerSeat].hand).toEqual(
      before.state.players[before.viewerSeat].hand,
    );
    // And play carries on from there.
    await playOn(players, (s) => s.state.version >= before.state.version + 2);
    await closeAll(players);
  });

  test('leaving during a game asks first, then the landlord finishes for you', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const players = [await newPlayer(browser, 'Alice'), await newPlayer(browser, 'Bob')];
    const [a, b] = players as [Player, Player];
    await openTable(players, 'seed=4&think=0');
    await deal(players);
    await readyAll(players);

    await b.page.getByRole('button', { name: 'Leave the table' }).click();
    const dialog = b.page.getByRole('dialog', { name: 'Leave the table?' });
    await dialog.getByRole('button', { name: 'Leave' }).click();
    await expect(b.page).toHaveURL(/\/$/);

    await expect(plaque(a.page, 'Bob')).toHaveAttribute('data-presence', 'takeover');
    const end = await playOn([a]);
    expect(end.state.winner).not.toBeNull();
    await expect(a.page.getByRole('group', { name: 'Game over' })).toBeVisible();
    await closeAll(players);
  });
});
