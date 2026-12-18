import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  get,
  onDisconnect,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
  type Database,
} from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/*
 * BUILD_PLAN.md §3.5 access matrix: for every row, allowed and denied cases.
 * Seed data is written with rules disabled; each test then acts as one user.
 */
let env: RulesTestEnvironment;

const CODE = 'ABCD';
const room = (path = '') => `rooms/${CODE}${path ? `/${path}` : ''}`;
const T = 1_700_000_000_000;

const human = (uid: string, name: string, extra: Record<string, unknown> = {}) => ({
  kind: 'human',
  uid,
  name,
  joinedAt: T,
  controller: 'self',
  ...extra,
});
const bot = (name: string) => ({ kind: 'bot', name, joinedAt: T });

function game(version: number, updatedBy: string, phase = 'play') {
  return {
    version,
    updatedBy,
    updatedAt: T,
    phase,
    order: 's0,s1',
    turn: 's0',
    firstSeat: 's0',
    stock: '',
    pile: '',
    burnedCount: 0,
    winner: '',
    players: { s0: { hand: 'AS', up: '', down: '------', ready: true } },
    last: '',
  };
}

/** A lobby with host alice in s0 and bob in s1. */
function lobby(status = 'lobby') {
  return {
    meta: { hostUid: 'alice', createdAt: T, status, gameNumber: 0 },
    seats: { s0: human('alice', 'Alice'), s1: human('bob', 'Bob') },
    members: {
      alice: { seat: 's0', name: 'Alice', joinedAt: T },
      bob: { seat: 's1', name: 'Bob', joinedAt: T },
    },
    presence: {
      alice: { online: true, lastChanged: T },
      bob: { online: true, lastChanged: T },
    },
  };
}

async function seed(data: unknown, path = room()) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await set(ref(ctx.database() as unknown as Database, path), data);
  });
}

const as = (uid: string) => env.authenticatedContext(uid).database() as unknown as Database;
const anon = () => env.unauthenticatedContext().database() as unknown as Database;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-shithead',
    database: {
      host: '127.0.0.1',
      port: 9000,
      rules: readFileSync('database.rules.json', 'utf8'),
    },
  });
});

beforeEach(async () => {
  await env.clearDatabase();
});

afterAll(async () => {
  await env?.cleanup();
});

describe('unauthenticated', () => {
  it('is denied everywhere', async () => {
    await seed({
      ...lobby(),
      game: game(3, 'alice'),
      chat: { m1: { uid: 'alice', name: 'Alice', text: 'Hi', ts: T } },
    });
    const db = anon();
    for (const path of ['', 'meta', 'seats', 'members', 'presence', 'game', 'results', 'chat']) {
      await assertFails(get(ref(db, room(path))));
    }
    await assertFails(get(ref(db, 'rooms')));
    await assertFails(get(ref(db, '/')));
    await assertFails(
      set(ref(db, 'rooms/WXYZ/meta'), {
        hostUid: 'x',
        createdAt: T,
        status: 'lobby',
        gameNumber: 0,
      }),
    );
    await assertFails(set(ref(db, room('seats/s2')), human('x', 'X')));
    await assertFails(
      set(ref(db, room('chat/m2')), { uid: 'x', name: 'X', text: 'Hi', ts: serverTimestamp() }),
    );
    await assertFails(remove(ref(db, room())));
  });
});

describe('rooms/$code', () => {
  it('lets the host delete the whole room', async () => {
    await seed(lobby());
    await assertSucceeds(remove(ref(as('alice'), room())));
  });

  it('does not let other members or strangers delete the room', async () => {
    await seed(lobby());
    await assertFails(remove(ref(as('bob'), room())));
    await assertFails(remove(ref(as('carol'), room())));
  });

  it('does not let the host write the room node with a value', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('alice'), room()), lobby()));
  });

  it('rejects invalid room codes', async () => {
    const db = as('alice');
    const meta = { hostUid: 'alice', createdAt: T, status: 'lobby', gameNumber: 0 };
    await assertSucceeds(set(ref(db, 'rooms/WXYZ/meta'), meta));
    for (const code of ['ABCI', 'ABCO', 'abcd', 'ABC', 'ABCDE', 'AB1D']) {
      await assertFails(set(ref(db, `rooms/${code}/meta`), meta));
    }
  });

  it('denies reading the room node or the rooms list', async () => {
    await seed(lobby());
    await assertFails(get(ref(as('alice'), room())));
    await assertFails(get(ref(as('alice'), 'rooms')));
  });
});

describe('meta', () => {
  const meta = (hostUid: string) => ({ hostUid, createdAt: T, status: 'lobby', gameNumber: 0 });

  it('is readable by any signed-in user', async () => {
    await seed(lobby());
    await assertSucceeds(get(ref(as('carol'), room('meta'))));
  });

  it('can be created only as yourself', async () => {
    await assertSucceeds(set(ref(as('alice'), room('meta')), meta('alice')));
    await env.clearDatabase();
    await assertFails(set(ref(as('alice'), room('meta')), meta('bob')));
  });

  it('creates a room atomically with the first seat and membership', async () => {
    await assertSucceeds(
      update(ref(as('alice'), room()), {
        meta: { hostUid: 'alice', createdAt: serverTimestamp(), status: 'lobby', gameNumber: 0 },
        'seats/s0': { ...human('alice', 'Alice'), joinedAt: serverTimestamp() },
        'members/alice': { seat: 's0', name: 'Alice', joinedAt: serverTimestamp() },
      }),
    );
  });

  it('cannot be overwritten by a non-member', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('carol'), room('meta')), meta('carol')));
    await assertFails(set(ref(as('carol'), room('meta/status')), 'playing'));
  });

  it('can be updated by members', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('bob'), room('meta/status')), 'playing'));
    await assertSucceeds(set(ref(as('bob'), room('meta/hostUid')), 'bob'));
  });

  it('cannot be deleted by a member', async () => {
    await seed(lobby());
    await assertFails(remove(ref(as('alice'), room('meta'))));
  });

  it('validates fields, types and the status enum', async () => {
    const db = as('alice');
    await assertFails(
      set(ref(db, room('meta')), { hostUid: 'alice', createdAt: T, status: 'lobby' }),
    );
    await assertFails(set(ref(db, room('meta')), { ...meta('alice'), status: 'pub' }));
    await assertFails(set(ref(db, room('meta')), { ...meta('alice'), createdAt: 'now' }));
    await assertFails(set(ref(db, room('meta')), { ...meta('alice'), gameNumber: -1 }));
    await assertFails(set(ref(db, room('meta')), { ...meta('alice'), extra: true }));
  });
});

describe('seats', () => {
  it('are readable by any signed-in user', async () => {
    await seed(lobby());
    await assertSucceeds(get(ref(as('carol'), room('seats'))));
  });

  it('(a) lets you claim an empty seat for yourself in the lobby', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('carol'), room('seats/s2')), human('carol', 'Carol')));
  });

  it('(a) lets you claim a seat between games', async () => {
    await seed(lobby('finished'));
    await assertSucceeds(set(ref(as('carol'), room('seats/s2')), human('carol', 'Carol')));
  });

  it('(a) lets you claim with a transaction-style write of the whole seats node', async () => {
    await seed(lobby());
    const seats = { ...lobby().seats, s2: human('carol', 'Carol') };
    await assertSucceeds(set(ref(as('carol'), room('seats')), seats));
  });

  it('(a) does not let a whole-seats write remove or change anyone else', async () => {
    await seed(lobby());
    await assertFails(
      set(ref(as('carol'), room('seats')), {
        s0: human('alice', 'Alice'),
        s2: human('carol', 'Carol'),
      }),
    );
    await assertFails(
      set(ref(as('carol'), room('seats')), {
        s0: human('alice', 'Alice'),
        s1: human('bob', 'Bobby'),
        s2: human('carol', 'Carol'),
      }),
    );
  });

  it('(a) cannot claim an occupied seat', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('carol'), room('seats/s1')), human('carol', 'Carol')));
  });

  it('(a) cannot claim a seat for someone else', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('carol'), room('seats/s2')), human('dave', 'Dave')));
  });

  it('(a) cannot claim during a game', async () => {
    await seed(lobby('playing'));
    await assertFails(set(ref(as('carol'), room('seats/s2')), human('carol', 'Carol')));
    const seats = { ...lobby().seats, s2: human('carol', 'Carol') };
    await assertFails(set(ref(as('carol'), room('seats')), seats));
  });

  it('(a) rejects seat keys outside s0–s4', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('carol'), room('seats/s5')), human('carol', 'Carol')));
    await assertFails(set(ref(as('carol'), room('seats/2')), human('carol', 'Carol')));
  });

  it('(b) lets you update and vacate your own seat', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('bob'), room('seats/s1/name')), 'Robert'));
    await assertSucceeds(
      update(ref(as('bob'), room('seats/s1')), { left: true, controller: 'bot' }),
    );
    await assertSucceeds(remove(ref(as('bob'), room('seats/s1'))));
  });

  it('(b) does not let you update or vacate someone else’s seat', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('bob'), room('seats/s0/name')), 'Mallory'));
    await assertFails(set(ref(as('carol'), room('seats/s0/name')), 'Mallory'));
    await assertFails(remove(ref(as('bob'), room('seats/s0'))));
    await assertFails(set(ref(as('bob'), room('seats/s0/uid')), 'bob'));
  });

  it('(c) lets the host add and remove bot seats', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('alice'), room('seats/s2')), bot('Landlord')));
    await assertSucceeds(remove(ref(as('alice'), room('seats/s2'))));
  });

  it('(c) does not let other members add or remove bots', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('bob'), room('seats/s2')), bot('Landlord')));
    await seed(bot('Landlord'), room('seats/s2'));
    await assertFails(remove(ref(as('bob'), room('seats/s2'))));
    await assertFails(remove(ref(as('carol'), room('seats/s2'))));
  });

  it('(c) does not let the host remove a human or turn one into a bot', async () => {
    await seed(lobby());
    await assertFails(remove(ref(as('alice'), room('seats/s1'))));
    await assertFails(set(ref(as('alice'), room('seats/s1')), bot('Bob')));
  });

  it('(d) lets any member set controller', async () => {
    await seed(lobby('playing'));
    await assertSucceeds(set(ref(as('alice'), room('seats/s1/controller')), 'bot'));
    await assertSucceeds(set(ref(as('alice'), room('seats/s1/controller')), 'self'));
  });

  it('(d) does not let a non-member set controller, or a member change anything else', async () => {
    await seed(lobby('playing'));
    await assertFails(set(ref(as('carol'), room('seats/s1/controller')), 'bot'));
    await assertFails(
      update(ref(as('alice'), room('seats/s1')), { controller: 'bot', left: true }),
    );
    await assertFails(set(ref(as('alice'), room('seats/s1/controller')), 'robot'));
  });

  it('(e) lets the host vacate a seat marked left', async () => {
    await seed(lobby('finished'));
    await seed(true, room('seats/s1/left'));
    await assertSucceeds(remove(ref(as('alice'), room('seats/s1'))));
  });

  it('(e) does not let a non-host vacate a left seat', async () => {
    const data = lobby('finished');
    data.seats = {
      ...data.seats,
      s2: human('carol', 'Carol', { left: true, controller: 'bot' }),
    } as typeof data.seats;
    await seed(data);
    await assertFails(remove(ref(as('bob'), room('seats/s2'))));
  });

  it('validates kind, name length and uid for humans', async () => {
    await seed(lobby());
    const db = as('carol');
    await assertFails(
      set(ref(db, room('seats/s2')), { ...human('carol', 'Carol'), kind: 'ghost' }),
    );
    await assertFails(set(ref(db, room('seats/s2')), human('carol', '')));
    await assertFails(set(ref(db, room('seats/s2')), human('carol', 'x'.repeat(21))));
    await assertFails(
      set(ref(db, room('seats/s2')), { kind: 'human', name: 'Carol', joinedAt: T }),
    );
    await assertFails(set(ref(db, room('seats/s2')), { ...human('carol', 'Carol'), extra: 1 }));
    await assertSucceeds(set(ref(db, room('seats/s2')), human('carol', 'x'.repeat(20))));
  });
});

describe('members', () => {
  it('are readable by members only', async () => {
    await seed(lobby());
    await assertSucceeds(get(ref(as('bob'), room('members'))));
    await assertFails(get(ref(as('carol'), room('members'))));
  });

  it('can be written for yourself only', async () => {
    await seed({ ...lobby(), seats: { ...lobby().seats, s2: human('carol', 'Carol') } });
    await assertFails(
      set(ref(as('bob'), room('members/carol')), { seat: 's2', name: 'Carol', joinedAt: T }),
    );
    await assertSucceeds(
      set(ref(as('carol'), room('members/carol')), { seat: 's2', name: 'Carol', joinedAt: T }),
    );
    await assertSucceeds(remove(ref(as('carol'), room('members/carol'))));
    await assertFails(remove(ref(as('carol'), room('members/bob'))));
  });

  it('must refer to a seat that is yours', async () => {
    await seed(lobby());
    await assertFails(
      set(ref(as('carol'), room('members/carol')), { seat: 's1', name: 'Carol', joinedAt: T }),
    );
    await assertFails(
      set(ref(as('carol'), room('members/carol')), { seat: 's2', name: 'Carol', joinedAt: T }),
    );
    await assertFails(
      set(ref(as('carol'), room('members/carol')), { seat: 's9', name: 'Carol', joinedAt: T }),
    );
  });

  it('can be created in the same update as the seat claim', async () => {
    await seed(lobby());
    await assertSucceeds(
      update(ref(as('carol'), room()), {
        'seats/s2': human('carol', 'Carol'),
        'members/carol': { seat: 's2', name: 'Carol', joinedAt: T },
      }),
    );
  });
});

describe('presence', () => {
  it('is readable by members only', async () => {
    await seed(lobby());
    await assertSucceeds(get(ref(as('bob'), room('presence'))));
    await assertFails(get(ref(as('carol'), room('presence'))));
  });

  it('can be written for yourself only, by a member', async () => {
    await seed(lobby());
    await assertSucceeds(
      set(ref(as('bob'), room('presence/bob')), { online: false, lastChanged: serverTimestamp() }),
    );
    await assertFails(
      set(ref(as('bob'), room('presence/alice')), { online: false, lastChanged: T }),
    );
    await assertFails(
      set(ref(as('carol'), room('presence/carol')), { online: true, lastChanged: T }),
    );
  });

  it('accepts the onDisconnect update before presence exists (BUILD_PLAN.md §3.6)', async () => {
    await seed(lobby());
    await seed(null, room('presence/bob'));
    const db = as('bob');
    await assertSucceeds(
      onDisconnect(ref(db, room('presence/bob'))).update({
        online: false,
        lastChanged: serverTimestamp(),
      }),
    );
    await assertFails(
      onDisconnect(ref(db, room('presence/alice'))).update({
        online: false,
        lastChanged: serverTimestamp(),
      }),
    );
  });

  it('validates online and lastChanged', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('bob'), room('presence/bob')), { online: 'yes', lastChanged: T }));
    await assertFails(
      set(ref(as('bob'), room('presence/bob')), { online: true, lastChanged: 'soon' }),
    );
    await assertFails(
      set(ref(as('bob'), room('presence/bob')), { online: true, lastChanged: T, x: 1 }),
    );
  });
});

describe('game', () => {
  it('is readable by members only', async () => {
    await seed({ ...lobby('playing'), game: game(3, 'alice') });
    await assertSucceeds(get(ref(as('bob'), room('game'))));
    await assertFails(get(ref(as('carol'), room('game'))));
  });

  it('requires the version to increase by exactly 1 and updatedBy to be you', async () => {
    await seed({ ...lobby('playing'), game: game(3, 'alice') });
    await assertSucceeds(set(ref(as('bob'), room('game')), game(4, 'bob')));
    await assertFails(set(ref(as('bob'), room('game')), game(4, 'bob')));
    await assertFails(set(ref(as('bob'), room('game')), game(6, 'bob')));
    await assertFails(set(ref(as('bob'), room('game')), game(5, 'alice')));
    await assertFails(set(ref(as('bob'), room('game/phase')), 'finished'));
  });

  it('is not writable by non-members', async () => {
    await seed({ ...lobby('playing'), game: game(3, 'alice') });
    await assertFails(set(ref(as('carol'), room('game')), game(4, 'carol')));
  });

  it('lets only the host write version 1 over no game', async () => {
    await seed(lobby());
    await assertFails(set(ref(as('bob'), room('game')), game(1, 'bob')));
    await assertSucceeds(set(ref(as('alice'), room('game')), game(1, 'alice')));
  });

  it('lets the host write version 1 over a finished game, but not a game in progress', async () => {
    await seed({ ...lobby('playing'), game: game(7, 'alice', 'play') });
    await assertFails(set(ref(as('alice'), room('game')), game(1, 'alice', 'rearrange')));
    await seed(game(9, 'bob', 'finished'), room('game'));
    await assertFails(set(ref(as('bob'), room('game')), game(1, 'bob', 'rearrange')));
    await assertSucceeds(set(ref(as('alice'), room('game')), game(1, 'alice', 'rearrange')));
  });

  it('lets the host deal in one update: game, status, gameNumber and left seats', async () => {
    const data = lobby('finished');
    await seed({
      ...data,
      meta: { ...data.meta, gameNumber: 1 },
      seats: { ...data.seats, s2: human('carol', 'Carol', { left: true, controller: 'bot' }) },
      game: game(40, 'bob', 'finished'),
    });
    const deal = (uid: string) => ({
      game: game(1, uid, 'rearrange'),
      'meta/status': 'playing',
      'meta/gameNumber': 2,
      'seats/s2': null,
    });
    await assertFails(update(ref(as('bob'), room()), deal('bob')));
    await assertSucceeds(update(ref(as('alice'), room()), deal('alice')));
  });

  it('requires the game fields and cannot be deleted', async () => {
    await seed({ ...lobby('playing'), game: game(3, 'alice') });
    const partial: Record<string, unknown> = game(4, 'bob');
    delete partial.order;
    await assertFails(set(ref(as('bob'), room('game')), partial));
    await assertFails(remove(ref(as('alice'), room('game'))));
  });
});

describe('results', () => {
  const result = { endedAt: T, winner: { seat: 's0', name: 'Alice' } };

  it('are readable by members only', async () => {
    await seed({ ...lobby('finished'), results: { g1: result } });
    await assertSucceeds(get(ref(as('bob'), room('results'))));
    await assertFails(get(ref(as('carol'), room('results'))));
  });

  it('are write-once, by members', async () => {
    await seed(lobby('finished'));
    await assertFails(set(ref(as('carol'), room('results/g1')), result));
    await assertSucceeds(set(ref(as('bob'), room('results/g1')), result));
    await assertFails(set(ref(as('alice'), room('results/g1')), result));
    await assertFails(remove(ref(as('alice'), room('results/g1'))));
  });

  it('must be keyed g1, g2, …', async () => {
    await seed(lobby('finished'));
    await assertFails(set(ref(as('bob'), room('results/1')), result));
    await assertFails(set(ref(as('bob'), room('results/game1')), result));
  });
});

describe('chat', () => {
  const msg = (uid: string, text: string) => ({ uid, name: 'Bob', text, ts: serverTimestamp() });

  it('is readable by members only', async () => {
    await seed(lobby());
    await assertSucceeds(get(ref(as('bob'), room('chat'))));
    await assertFails(get(ref(as('carol'), room('chat'))));
  });

  it('is create-only, as yourself, with ts = now', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('bob'), room('chat/m1')), msg('bob', 'Cheers!')));
    await assertFails(set(ref(as('bob'), room('chat/m1')), msg('bob', 'Edited')));
    await assertFails(remove(ref(as('bob'), room('chat/m1'))));
    await assertFails(set(ref(as('bob'), room('chat/m2')), msg('alice', 'Cheers!')));
    await assertFails(set(ref(as('bob'), room('chat/m3')), { ...msg('bob', 'Cheers!'), ts: T }));
    await assertFails(set(ref(as('carol'), room('chat/m4')), msg('carol', 'Cheers!')));
  });

  it('allows 1–200 characters and no extra fields', async () => {
    await seed(lobby());
    await assertSucceeds(set(ref(as('bob'), room('chat/a')), msg('bob', 'x'.repeat(200))));
    await assertFails(set(ref(as('bob'), room('chat/b')), msg('bob', 'x'.repeat(201))));
    await assertFails(set(ref(as('bob'), room('chat/c')), msg('bob', '')));
    await assertFails(set(ref(as('bob'), room('chat/d')), { ...msg('bob', 'Hi'), colour: 'red' }));
  });

  it('needs every field, with the right types', async () => {
    await seed(lobby());
    const { uid, name, text, ts } = msg('bob', 'Hi');
    await assertFails(set(ref(as('bob'), room('chat/e')), { uid, name, ts }));
    await assertFails(set(ref(as('bob'), room('chat/f')), { uid, text, ts }));
    await assertFails(set(ref(as('bob'), room('chat/g')), { uid, name, text }));
    await assertFails(set(ref(as('bob'), room('chat/h')), { uid, name, text: 42, ts }));
    await assertFails(set(ref(as('bob'), room('chat/i')), { uid, name: '', text, ts }));
    await assertFails(set(ref(as('bob'), room('chat/j')), { uid, name: 'x'.repeat(21), text, ts }));
  });

  it('cannot be written or cleared as a whole', async () => {
    await seed({ ...lobby(), chat: { m1: { uid: 'alice', name: 'Alice', text: 'Hi', ts: T } } });
    await assertFails(set(ref(as('alice'), room('chat')), { m2: msg('alice', 'Hi') }));
    await assertFails(remove(ref(as('alice'), room('chat'))));
    await assertFails(update(ref(as('bob'), room('chat/m1')), { text: 'Edited' }));
  });

  it('is closed to signed-out visitors', async () => {
    await seed(lobby());
    await assertFails(get(ref(anon(), room('chat'))));
    await assertFails(set(ref(anon(), room('chat/k')), msg('bob', 'Hi')));
  });

  it('stays readable and writable to members through a game', async () => {
    await seed({ ...lobby('playing'), game: game(3, 'alice') });
    await assertSucceeds(set(ref(as('alice'), room('chat/l')), msg('alice', 'Your round')));
    await assertSucceeds(get(ref(as('bob'), room('chat'))));
  });
});
