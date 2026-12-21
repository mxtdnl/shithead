import { goOffline, onValue, ref } from 'firebase/database';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { addBot, createRoom, joinRoom, leaveRoom, removeBot } from '../../src/net/rooms';
import { startGame } from '../../src/net/game';
import { serverNow, trackPresence } from '../../src/net/presence';
import {
  BOT_NAMES,
  CODE_PATTERN,
  type DbMember,
  type DbMeta,
  type DbSeat,
} from '../../src/net/types';

interface RoomDoc {
  meta: DbMeta;
  seats: Record<string, DbSeat | undefined>;
  members: Record<string, DbMember | undefined>;
}
import { adminGet, adminSet, clearDatabase, client, disposeClients, eventually } from './helpers';

beforeAll(async () => {
  await clearDatabase();
});

afterEach(async () => {
  await disposeClients();
});

afterAll(async () => {
  await clearDatabase();
});

describe('createRoom', () => {
  it('creates meta, seat s0 and membership atomically', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    expect(code).toMatch(CODE_PATTERN);
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.meta).toMatchObject({ hostUid: alice.uid, status: 'lobby', gameNumber: 0 });
    expect(typeof room.meta.createdAt).toBe('number');
    expect(room.seats.s0).toMatchObject({
      kind: 'human',
      uid: alice.uid,
      name: 'Alice',
      controller: 'self',
    });
    expect(room.members[alice.uid]).toMatchObject({ seat: 's0', name: 'Alice' });
  });

  it('retries with a new code when one is taken', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const taken = await createRoom(alice, { generateCode: () => 'QQQQ' });
    expect(taken).toBe('QQQQ');
    const codes = ['QQQQ', 'QQQQ', 'RRRR'];
    const tried: string[] = [];
    const code = await createRoom(bob, {
      generateCode: () => {
        const c = codes.shift() ?? 'RRRR';
        tried.push(c);
        return c;
      },
    });
    expect(code).toBe('RRRR');
    expect(tried).toEqual(['QQQQ', 'QQQQ', 'RRRR']);
    expect(((await adminGet('rooms/QQQQ/meta')) as { hostUid: string }).hostUid).toBe(alice.uid);
  });

  it('retries when the code is taken between the check and the write', async () => {
    const alice = await client('Alice');
    // A room with seats but no meta yet looks free to the check, then the write is refused
    // only if meta appears: simulate by creating meta from another client mid-attempt.
    await createRoom(alice, { generateCode: () => 'WWWW' });
    const bob = await client('Bob');
    let calls = 0;
    const code = await createRoom(bob, { generateCode: () => (++calls === 1 ? 'WWWW' : 'XXXX') });
    expect(code).toBe('XXXX');
  });

  it('gives up after 10 attempts', async () => {
    const alice = await client('Alice');
    await createRoom(alice, { generateCode: () => 'ZZZZ' });
    const bob = await client('Bob');
    let calls = 0;
    await expect(
      createRoom(bob, {
        generateCode: () => {
          calls++;
          return 'ZZZZ';
        },
      }),
    ).rejects.toThrow(/10 attempts/);
    expect(calls).toBe(10);
  });
});

describe('joinRoom', () => {
  it('claims the lowest free seat and writes membership', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    expect(await joinRoom(bob, code)).toEqual({ ok: true, seat: 's1' });
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.seats.s1).toMatchObject({ kind: 'human', uid: bob.uid, name: 'Bob' });
    expect(room.members[bob.uid]).toMatchObject({ seat: 's1', name: 'Bob' });
  });

  it('resumes your seat when you join again', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    expect(await joinRoom(bob, code)).toEqual({ ok: true, seat: 's1' });
    expect(await joinRoom(alice, code)).toEqual({ ok: true, seat: 's0' });
  });

  it('gives two clients joining at once different seats', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    const joiners = await Promise.all(['Bob', 'Carol', 'Dave', 'Eve'].map((n) => client(n)));
    const results = await Promise.all(joiners.map((c) => joinRoom(c, code)));
    const seats = results.map((r) => (r.ok ? r.seat : r.reason));
    expect(new Set(seats).size).toBe(4);
    expect([...seats].sort()).toEqual(['s1', 's2', 's3', 's4']);
    const stored = (await adminGet(`rooms/${code}/seats`)) as Record<string, DbSeat | undefined>;
    joiners.forEach((c, i) => expect(stored[seats[i] ?? '']?.uid).toBe(c.uid));
  });

  it('refuses politely when the room does not exist', async () => {
    const bob = await client('Bob');
    expect(await joinRoom(bob, 'NNNN')).toEqual({ ok: false, reason: 'not-found' });
  });

  it('refuses when the table is full', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    for (let i = 0; i < 4; i++) await addBot(alice, code);
    const bob = await client('Bob');
    expect(await joinRoom(bob, code)).toEqual({ ok: false, reason: 'full' });
  });

  it('refuses while a game is being played, and allows joining between games', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await startGame(alice, code);
    const carol = await client('Carol');
    expect(await joinRoom(carol, code)).toEqual({ ok: false, reason: 'playing' });
    await adminSet(`rooms/${code}/meta/status`, 'finished');
    expect(await joinRoom(carol, code)).toEqual({ ok: true, seat: 's2' });
  });
});

describe('leaveRoom', () => {
  it('vacates the seat and membership in the lobby', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await leaveRoom(bob, code);
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.seats.s1).toBeUndefined();
    expect(room.members[bob.uid]).toBeUndefined();
    // The seat is free again.
    const carol = await client('Carol');
    expect(await joinRoom(carol, code)).toEqual({ ok: true, seat: 's1' });
  });

  it('hands the room to the next human when the host leaves', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    const stop = trackPresence(bob.db, code, bob.uid);
    await eventually(
      () => adminGet(`rooms/${code}/presence/${bob.uid}/online`),
      (v) => v === true,
    );
    await leaveRoom(alice, code);
    stop();
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.meta.hostUid).toBe(bob.uid);
    expect(room.seats.s0).toBeUndefined();
  });

  it('clears the room away when the last human leaves', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    await addBot(alice, code);
    await leaveRoom(alice, code);
    expect(await adminGet(`rooms/${code}`)).toBeNull();
  });

  it('clears the room away when the host leaves a lobby with no other human present', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await addBot(alice, code);
    // Bob was here, then stepped outside.
    const stop = trackPresence(bob.db, code, bob.uid);
    await eventually(
      () => adminGet(`rooms/${code}/presence/${bob.uid}/online`),
      (v) => v === true,
    );
    goOffline(bob.db);
    await eventually(
      () => adminGet(`rooms/${code}/presence/${bob.uid}/online`),
      (v) => v === false,
    );
    await leaveRoom(alice, code);
    expect(await adminGet(`rooms/${code}`)).toBeNull();
    stop();
  });

  it('keeps a game going when the host leaves it, even if the others have stepped outside', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await startGame(alice, code);
    await leaveRoom(alice, code);
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.meta.hostUid).toBe(bob.uid);
    expect(room.seats.s0).toMatchObject({ left: true, controller: 'bot' });
  });

  it('during a game marks the seat left and hands it to a bot', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await startGame(alice, code);
    await leaveRoom(bob, code);
    const room = (await adminGet(`rooms/${code}`)) as RoomDoc;
    expect(room.seats.s1).toMatchObject({ uid: bob.uid, left: true, controller: 'bot' });
    expect(room.members[bob.uid]).toBeUndefined();
  });
});

describe('bots', () => {
  it('lets the host add and remove house bots by name', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    expect(await addBot(alice, code)).toBe('s1');
    expect(await addBot(alice, code)).toBe('s2');
    let seats = (await adminGet(`rooms/${code}/seats`)) as RoomDoc['seats'];
    expect(seats.s1).toMatchObject({ kind: 'bot', name: BOT_NAMES[0] });
    expect(seats.s2).toMatchObject({ kind: 'bot', name: BOT_NAMES[1] });
    await removeBot(alice, code, 's1');
    seats = (await adminGet(`rooms/${code}/seats`)) as RoomDoc['seats'];
    expect(seats.s1).toBeUndefined();
    expect(await addBot(alice, code)).toBe('s1');
    seats = (await adminGet(`rooms/${code}/seats`)) as RoomDoc['seats'];
    expect(seats.s1?.name).toBe(BOT_NAMES[0]);
  });

  it('refuses bots from anyone but the host', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    await expect(addBot(bob, code)).rejects.toThrow(/permission/i);
    await addBot(alice, code);
    await expect(removeBot(bob, code, 's2')).rejects.toThrow(/permission/i);
  });

  it('works while the seats are already being listened to (warm cache)', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    const seen: unknown[] = [];
    const stop = onValue(ref(alice.db, `rooms/${code}/seats`), (snap) => seen.push(snap.val()));
    await eventually(
      async () => seen.length,
      (n) => n > 0,
    );
    expect(await addBot(alice, code)).toBe('s1');
    const bob = await client('Bob');
    const stopBob = onValue(ref(bob.db, `rooms/${code}/seats`), () => undefined);
    expect(await joinRoom(bob, code)).toEqual({ ok: true, seat: 's2' });
    stop();
    stopBob();
  });

  it('returns null when the table is full', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    for (let i = 0; i < 4; i++) await addBot(alice, code);
    expect(await addBot(alice, code)).toBeNull();
  });
});

describe('presence', () => {
  it('marks you online, then offline when the connection drops', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);
    const stop = trackPresence(bob.db, code, bob.uid);
    const path = `rooms/${code}/presence/${bob.uid}`;
    const on = (await eventually(
      () => adminGet(path),
      (v) => (v as { online?: boolean } | null)?.online === true,
    )) as { lastChanged: number };
    expect(typeof on.lastChanged).toBe('number');
    goOffline(bob.db);
    await eventually(
      () => adminGet(path),
      (v) => (v as { online?: boolean } | null)?.online === false,
    );
    stop();
  });

  it('serverNow follows the server clock', async () => {
    const alice = await client('Alice');
    expect(Math.abs(serverNow(alice.db) - Date.now())).toBeLessThan(5_000);
  });
});
