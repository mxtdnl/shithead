import { goOffline, goOnline } from 'firebase/database';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMove,
  createGame,
  createRng,
  legalMoves,
  toDb,
  type GameState,
  type Move,
  type SeatId,
} from '../../src/engine';
import { botView, chooseMove, chooseRearrange } from '../../src/bots';
import { BotRunner } from '../../src/drivers/BotRunner';
import { FirebaseDriver, startLiveGame } from '../../src/drivers/FirebaseDriver';
import type { DriverSnapshot } from '../../src/drivers/GameDriver';
import {
  recordResults,
  startGame,
  submitMove,
  watchReclaim,
  type DbRoomGame,
} from '../../src/net/game';
import { trackPresence } from '../../src/net/presence';
import { startReferee } from '../../src/net/referee';
import { addBot, createRoom, joinRoom, leaveRoom, type NetContext } from '../../src/net/rooms';
import type { DbResult } from '../../src/net/results';
import type { DbMeta, DbSeat } from '../../src/net/types';
import { adminGet, adminSet, clearDatabase, client, disposeClients, eventually } from './helpers';

/*
 * Live play over the emulator (BUILD_PLAN.md §5, Session 9): FirebaseDriver, the move
 * transaction, the referee's duties, takeover and reclaim, and rematches.
 */

const stops: (() => void)[] = [];

beforeAll(async () => {
  await clearDatabase();
});

afterEach(async () => {
  for (const stop of stops.splice(0)) stop();
  await disposeClients();
});

afterAll(async () => {
  await clearDatabase();
});

type Client = Awaited<ReturnType<typeof client>>;

/** Alice hosts, Bob joins; both report presence. */
async function twoPlayers(): Promise<{ alice: Client; bob: Client; code: string }> {
  const alice = await client('Alice');
  const bob = await client('Bob');
  const code = await createRoom(alice);
  await joinRoom(bob, code);
  stops.push(trackPresence(alice.db, code, alice.uid), trackPresence(bob.db, code, bob.uid));
  await eventually(
    () => adminGet(`rooms/${code}/presence`),
    (p) => {
      const map = p as Record<string, { online: boolean }> | null;
      return map?.[alice.uid]?.online === true && map?.[bob.uid]?.online === true;
    },
  );
  return { alice, bob, code };
}

function driverFor(ctx: NetContext, code: string, takeoverMs?: number): FirebaseDriver {
  const driver = new FirebaseDriver({ ctx, code, takeoverMs, tickMs: 100 });
  stops.push(() => driver.dispose());
  return driver;
}

/** Resolves with the first snapshot that passes `check`. */
function waitFor(
  driver: FirebaseDriver,
  check: (s: DriverSnapshot) => boolean,
  ms = 10_000,
): Promise<DriverSnapshot> {
  return new Promise((resolve, reject) => {
    let unsubscribe: () => void = () => {};
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error(`Timed out; last ${JSON.stringify(driver.value?.state.version)}`));
    }, ms);
    unsubscribe = driver.subscribe((s) => {
      if (!check(s)) return;
      clearTimeout(timer);
      queueMicrotask(() => unsubscribe());
      resolve(s);
    });
  });
}

const game = async (code: string) => (await adminGet(`rooms/${code}/game`)) as DbRoomGame;

/** Plays a game locally with the bots until it ends. */
function finishLocally(order: SeatId[], seed: number): GameState {
  const rng = createRng(seed);
  let state = createGame({ order, firstSeat: order[0] as SeatId, rng });
  for (const seat of order) state = expectOk(applyMove(state, { type: 'ready', seat }));
  for (let i = 0; i < 5_000 && state.phase !== 'finished'; i++) {
    const move = chooseMove(botView(state, state.turn), rng) as Move;
    state = expectOk(applyMove(state, move));
  }
  if (state.phase !== 'finished') throw new Error('Game did not finish');
  return state;
}

function expectOk(r: ReturnType<typeof applyMove>): GameState {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

/** Puts a finished game on the table as game n, still marked "playing". */
async function seedFinished(code: string, state: GameState, uid: string, n = 1) {
  await adminSet(`rooms/${code}/game`, {
    ...toDb(state),
    updatedBy: uid,
    updatedAt: Date.now(),
  });
  await adminSet(`rooms/${code}/meta/status`, 'playing');
  await adminSet(`rooms/${code}/meta/gameNumber`, n);
}

describe('FirebaseDriver', () => {
  it('plays a seeded two-player game to completion between two clients', async () => {
    const { alice, bob, code } = await twoPlayers();
    const result = await startLiveGame(alice, code, { rng: createRng(42) });
    expect(result).toMatchObject({ ok: true, gameNumber: 1 });
    const meta = (await adminGet(`rooms/${code}/meta`)) as DbMeta;
    expect(meta).toMatchObject({ status: 'playing', gameNumber: 1 });
    expect(await game(code)).toMatchObject({ version: 1, updatedBy: alice.uid });

    const drivers = { s0: driverFor(alice, code), s1: driverFor(bob, code) } as const;
    const rng = createRng(7);
    let snap = await waitFor(drivers.s0, (s) => s.state.version === 1);
    expect(snap.viewerSeat).toBe('s0');
    expect((await waitFor(drivers.s1, () => true)).viewerSeat).toBe('s1');

    for (let moves = 0; snap.state.phase !== 'finished'; moves++) {
      if (moves > 2_000) throw new Error('Game did not finish');
      const { state } = snap;
      const seat: SeatId =
        state.phase === 'rearrange'
          ? (state.order.find((s) => !state.players[s].ready) as SeatId)
          : state.turn;
      const move = chooseMove(botView(state, seat), rng) as Move;
      const owner = drivers[seat as 's0' | 's1'];
      const submitted = await owner.submit(move);
      expect(submitted, JSON.stringify(move)).toEqual({ ok: true, value: undefined });
      // Both clients see the move land.
      const v = state.version + 1;
      await waitFor(drivers.s0, (s) => s.state.version >= v);
      snap = await waitFor(drivers.s1, (s) => s.state.version >= v);
    }
    expect(snap.state.winner).not.toBeNull();
    const stored = await game(code);
    expect(stored.phase).toBe('finished');
    expect(stored.version).toBe(snap.state.version);
    expect([alice.uid, bob.uid]).toContain(stored.updatedBy);
    expect(typeof stored.updatedAt).toBe('number');

    // The referee puts it on the slate and closes the game.
    stops.push(startReferee({ ctx: alice, code }));
    const r = (await eventually(
      () => adminGet(`rooms/${code}/results/g1`),
      (v) => v !== null,
    )) as DbResult;
    expect(r.winner.seat).toBe(snap.state.winner);
    expect(r.players.s0).toMatchObject({ name: 'Alice', kind: 'human', uid: alice.uid });
    await eventually(
      () => adminGet(`rooms/${code}/meta/status`),
      (s) => s === 'finished',
    );
  });

  it('applies exactly one of two concurrent submits for the same version', async () => {
    const { alice, bob, code } = await twoPlayers();
    await startLiveGame(alice, code, { rng: createRng(1) });
    const a = driverFor(alice, code);
    const b = driverFor(bob, code);
    await waitFor(a, (s) => s.state.version === 1);
    await waitFor(b, (s) => s.state.version === 1);

    // Different moves, both made against version 1.
    const results = await Promise.all([
      a.submit({ type: 'ready', seat: 's0' }, { expectedVersion: 1 }),
      b.submit({ type: 'ready', seat: 's1' }, { expectedVersion: 1 }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const refused = results.find((r) => !r.ok);
    expect(refused).toMatchObject({ ok: false, error: { code: 'STALE_OR_ILLEGAL' } });
    expect((await game(code)).version).toBe(2);

    // The same move from both clients at once (a double tap on two devices).
    await a.submit({ type: 'ready', seat: 's0' });
    await b.submit({ type: 'ready', seat: 's1' });
    const snap = await waitFor(a, (s) => s.state.phase === 'play');
    const move = legalMoves(snap.state, snap.state.turn).find((m) => m.type === 'play') as Move;
    const twice = await Promise.all([a.submit(move), b.submit(move)]);
    expect(twice.filter((r) => r.ok)).toHaveLength(1);
    expect((await game(code)).version).toBe(snap.state.version + 1);
  });

  it('rejects an illegal move without changing the game', async () => {
    const { alice, bob, code } = await twoPlayers();
    await startLiveGame(alice, code, { rng: createRng(3) });
    const a = driverFor(alice, code);
    await waitFor(a, (s) => s.state.version === 1);
    await a.submit({ type: 'ready', seat: 's0' });
    await submitMove(bob, code, { type: 'ready', seat: 's1' });
    const snap = await waitFor(a, (s) => s.state.phase === 'play');
    const before = await game(code);

    const other: SeatId = snap.state.turn === 's0' ? 's1' : 's0';
    const card = snap.state.players[other].hand[0];
    if (!card) throw new Error('No card');
    const outOfTurn = await submitMove(other === 's0' ? alice : bob, code, {
      type: 'play',
      seat: other,
      cards: [card],
    });
    expect(outOfTurn).toMatchObject({ ok: false, code: 'STALE_OR_ILLEGAL', rule: 'NOT_YOUR_TURN' });
    const notHeld = await a.submit({ type: 'play', seat: snap.state.turn, cards: ['AS', 'AH'] });
    expect(notHeld.ok).toBe(false);
    expect(await game(code)).toEqual(before);
  });

  it('starts from the server value when the local cache is empty', async () => {
    const { alice, bob, code } = await twoPlayers();
    await startLiveGame(alice, code, { rng: createRng(5) });
    // Bob has never read the game: the transaction first sees null and must retry.
    expect(await submitMove(bob, code, { type: 'ready', seat: 's1' })).toMatchObject({ ok: true });
    expect((await game(code)).version).toBe(2);
  });
});

describe('referee', () => {
  it('writes results exactly once even when two clients both think they are referee', async () => {
    const { alice, bob, code } = await twoPlayers();
    await startLiveGame(alice, code, { rng: createRng(9) });
    const finished = finishLocally(['s0', 's1'], 11);
    await seedFinished(code, finished, alice.uid);

    // Direct race: exactly one write lands.
    const seats = (await adminGet(`rooms/${code}/seats`)) as Record<string, DbSeat>;
    const input = { gameNumber: 1, state: finished, seats };
    const wrote = await Promise.all([
      recordResults(alice, code, input),
      recordResults(bob, code, input),
    ]);
    expect(wrote.filter(Boolean)).toHaveLength(1);
    const first = (await adminGet(`rooms/${code}/results/g1`)) as DbResult;
    expect(first.winner.seat).toBe(finished.winner);
    expect(((await adminGet(`rooms/${code}/meta`)) as DbMeta).status).toBe('finished');

    // Two referees on game 2: one result, unchanged after both have run.
    await seedFinished(code, finishLocally(['s0', 's1'], 12), alice.uid, 2);
    const always = () => true;
    stops.push(startReferee({ ctx: alice, code, isReferee: always, tickMs: 50 }));
    stops.push(startReferee({ ctx: bob, code, isReferee: always, tickMs: 50 }));
    await eventually(
      () => adminGet(`rooms/${code}/meta/status`),
      (s) => s === 'finished',
    );
    const second = (await adminGet(`rooms/${code}/results/g2`)) as DbResult;
    await new Promise((r) => setTimeout(r, 300));
    expect(await adminGet(`rooms/${code}/results/g2`)).toEqual(second);
    expect(await adminGet(`rooms/${code}/results/g1`)).toEqual(first);
  });

  it('hands a disconnected seat to the landlord after TAKEOVER_MS, then back on reconnect', async () => {
    const { alice, bob, code } = await twoPlayers();
    await startLiveGame(alice, code, { rng: createRng(21) });
    const a = driverFor(alice, code, 600);
    stops.push(
      startReferee({
        ctx: alice,
        code,
        takeoverMs: 600,
        tickMs: 50,
        runBots: () => {
          const runner = new BotRunner(a, { thinkMs: 0, rng: createRng(2) });
          return () => runner.dispose();
        },
      }),
    );
    stops.push(watchReclaim(bob, code));
    await waitFor(a, (s) => s.state.version === 1);

    // Bob's connection drops: his seat waits, counting down, then the landlord steps in.
    goOffline(bob.db);
    const away = await waitFor(a, (s) => s.seats.s1?.presence === 'offline');
    expect(away.seats.s1).toMatchObject({ controller: 'self', awayGraceSeconds: 1 });
    expect(away.seats.s1?.awaySecondsLeft).toBeGreaterThan(0);
    const taken = await waitFor(a, (s) => s.seats.s1?.controller === 'bot');
    expect(taken.seats.s1?.awaySecondsLeft).toBeUndefined();
    expect(((await adminGet(`rooms/${code}/seats/s1`)) as DbSeat).controller).toBe('bot');

    // The game goes on: the landlord readies Bob's seat and plays it when its turn comes.
    await a.submit({ type: 'ready', seat: 's0' });
    await waitFor(a, (s) => s.state.phase === 'play');
    const rng = createRng(13);
    const botMoved = (snap: DriverSnapshot) => {
      const last = snap.state.last;
      return (
        !!last &&
        (last.type === 'play' || last.type === 'pickup' || last.type === 'failedDown') &&
        last.seat === 's1'
      );
    };
    const deadline = Date.now() + 15_000;
    let played = a.value as DriverSnapshot;
    while (!botMoved(played) && played.state.phase === 'play') {
      if (Date.now() > deadline) throw new Error('The landlord never played');
      if (played.state.turn === 's0') {
        await a.submit(chooseMove(botView(played.state, 's0'), rng) as Move);
      }
      await new Promise((r) => setTimeout(r, 50));
      played = a.value as DriverSnapshot;
    }
    expect(played.state.players.s1.ready).toBe(true);

    // Bob comes back: his client takes the seat back.
    goOnline(bob.db);
    const back = await waitFor(a, (s) => s.seats.s1?.controller === 'self', 10_000);
    expect(back.seats.s1?.presence).toBe('online');
  });

  it('moves the host to the referee after the host has been away TAKEOVER_MS', async () => {
    const { alice, bob, code } = await twoPlayers();
    stops.push(startReferee({ ctx: bob, code, takeoverMs: 400, tickMs: 50 }));
    goOffline(alice.db);
    await eventually(
      () => adminGet(`rooms/${code}/meta/hostUid`),
      (h) => h === bob.uid,
    );
  });
});

describe('rematch', () => {
  async function threeWithBot() {
    const { alice, bob, code } = await twoPlayers();
    await addBot(alice, code); // s2
    await startGame(alice, code, { rng: createRng(4), botRearrange: chooseRearrange });
    return { alice, bob, code };
  }

  async function slate(
    code: string,
    alice: Client,
    bob: Client,
    shitheads: Record<string, string>,
  ) {
    const result: Omit<DbResult, 'endedAt'> & { endedAt: number } = {
      endedAt: Date.now(),
      winner: { seat: 's0', name: 'Alice', uid: alice.uid },
      shitheads: shitheads as DbResult['shitheads'],
      counts: { s0: 0, s1: 9, s2: 9 },
      players: {
        s0: { name: 'Alice', kind: 'human', uid: alice.uid },
        s1: { name: 'Bob', kind: 'human', uid: bob.uid },
        s2: { name: 'Landlord', kind: 'bot' },
      },
    };
    await adminSet(`rooms/${code}/results/g1`, result);
    await adminSet(`rooms/${code}/game/phase`, 'finished');
    await adminSet(`rooms/${code}/game/winner`, 's0');
    await adminSet(`rooms/${code}/meta/status`, 'finished');
  }

  it('starts with the previous Shithead', async () => {
    const { alice, bob, code } = await threeWithBot();
    await slate(code, alice, bob, { s1: 'Bob' });
    for (let seed = 0; seed < 3; seed++) {
      const r = await startGame(alice, code, { rng: createRng(seed) });
      expect(r).toEqual({ ok: true, gameNumber: 2, firstSeat: 's1' });
      // Put game 2 back to finished to try again from the same slate.
      await adminSet(`rooms/${code}/game/phase`, 'finished');
      await adminSet(`rooms/${code}/meta/gameNumber`, 1);
    }
    const g = await game(code);
    expect(g.version).toBe(1);
    expect(g.firstSeat).toBe('s1');
    expect(g.order).toBe('s0,s1,s2');
  });

  it('picks among tied Shitheads, and ignores one who has left (removing their seat)', async () => {
    const { alice, bob, code } = await threeWithBot();
    // Bob leaves during game 1: his seat is marked left and the landlord plays it.
    await leaveRoom(bob, code);
    await slate(code, alice, bob, { s1: 'Bob', s2: 'Landlord' });
    const r = await startGame(alice, code, { rng: createRng(8) });
    expect(r).toEqual({ ok: true, gameNumber: 2, firstSeat: 's2' });
    const room = (await adminGet(`rooms/${code}`)) as {
      seats: Record<string, DbSeat | undefined>;
      meta: DbMeta;
    };
    expect(room.seats.s1).toBeUndefined();
    expect(room.meta).toMatchObject({ status: 'playing', gameNumber: 2 });
    expect((await game(code)).order).toBe('s0,s2');
  });

  it('chooses at random when the Shithead is gone and someone new sits in their chair', async () => {
    const { alice, bob, code } = await threeWithBot();
    await slate(code, alice, bob, { s1: 'Bob' });
    await leaveRoom(bob, code); // between games: the chair empties
    const carol = await client('Carol');
    expect(await joinRoom(carol, code)).toEqual({ ok: true, seat: 's1' });
    const firsts = new Set<string>();
    for (let seed = 0; seed < 8; seed++) {
      const r = await startGame(alice, code, { rng: createRng(seed) });
      if (!r.ok) throw new Error(r.reason);
      firsts.add(r.firstSeat);
      await adminSet(`rooms/${code}/game/phase`, 'finished');
      await adminSet(`rooms/${code}/meta/gameNumber`, 1);
    }
    expect(firsts.size).toBeGreaterThan(1);
  });

  it('refuses a rematch from anyone but the host, or while a game is on', async () => {
    const { alice, bob, code } = await threeWithBot();
    expect(await startGame(alice, code)).toEqual({ ok: false, reason: 'in-progress' });
    await slate(code, alice, bob, { s1: 'Bob' });
    expect(await startGame(bob, code)).toEqual({ ok: false, reason: 'not-host' });
  });
});
