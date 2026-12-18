import { describe, expect, it } from 'vitest';
import { hostMigration, msUntilTakeover, referee, TAKEOVER_MS } from './roles';
import type { DbPresenceMap, DbSeat, DbSeats } from './types';

const T = 1_000_000;
const alice: DbSeat = {
  kind: 'human',
  uid: 'alice',
  name: 'Alice',
  joinedAt: T,
  controller: 'self',
};
const bob: DbSeat = {
  kind: 'human',
  uid: 'bob',
  name: 'Bob',
  joinedAt: T + 10,
  controller: 'self',
};
const carol: DbSeat = {
  kind: 'human',
  uid: 'carol',
  name: 'Carol',
  joinedAt: T + 20,
  controller: 'self',
};
const seats: DbSeats = {
  s0: alice,
  s1: { kind: 'bot', name: 'Landlord', joinedAt: T - 50 },
  s2: bob,
  s3: carol,
};
const online = (uid: string, at = T) => ({ [uid]: { online: true, lastChanged: at } });
const offline = (uid: string, at: number) => ({ [uid]: { online: false, lastChanged: at } });

describe('referee', () => {
  it('is the online human with the earliest joinedAt', () => {
    const presence: DbPresenceMap = { ...online('alice'), ...online('bob'), ...online('carol') };
    expect(referee(seats, presence)).toBe('alice');
  });

  it('skips offline humans and bots', () => {
    const presence: DbPresenceMap = {
      ...offline('alice', T),
      ...online('bob'),
      ...online('carol'),
    };
    expect(referee(seats, presence)).toBe('bob');
  });

  it('skips humans who have left', () => {
    const left: DbSeats = { ...seats, s0: { ...alice, left: true, controller: 'bot' } };
    expect(referee(left, { ...online('alice'), ...online('bob') })).toBe('bob');
  });

  it('breaks joinedAt ties by seat order', () => {
    const tied: DbSeats = { s3: { ...carol, joinedAt: T }, s2: { ...bob, joinedAt: T } };
    expect(referee(tied, { ...online('bob'), ...online('carol') })).toBe('bob');
  });

  it('is null when nobody is online', () => {
    expect(referee(seats, {})).toBeNull();
    expect(referee(null, null)).toBeNull();
  });
});

describe('msUntilTakeover', () => {
  it('counts down from lastChanged while offline', () => {
    const presence = offline('bob', T);
    expect(msUntilTakeover(presence, 'bob', T + 1_000)).toBe(TAKEOVER_MS - 1_000);
    expect(msUntilTakeover(presence, 'bob', T + TAKEOVER_MS + 5)).toBe(0);
    expect(msUntilTakeover(presence, 'bob', T + 1_000, 2_000)).toBe(1_000);
  });

  it('is Infinity while online or unknown', () => {
    expect(msUntilTakeover(online('bob'), 'bob', T)).toBe(Infinity);
    expect(msUntilTakeover({}, 'bob', T)).toBe(Infinity);
  });
});

describe('hostMigration', () => {
  const meta = { hostUid: 'alice' };

  it('keeps an online host', () => {
    expect(hostMigration(meta, seats, { ...online('alice'), ...online('bob') }, T)).toBeNull();
  });

  it('waits TAKEOVER_MS after the host goes offline, then hands to the referee', () => {
    const presence = { ...offline('alice', T), ...online('bob'), ...online('carol') };
    expect(hostMigration(meta, seats, presence, T + TAKEOVER_MS - 1)).toBeNull();
    expect(hostMigration(meta, seats, presence, T + TAKEOVER_MS)).toBe('bob');
  });

  it('honours a custom TAKEOVER_MS', () => {
    const presence = { ...offline('alice', T), ...online('bob') };
    expect(hostMigration(meta, seats, presence, T + 1_999, 2_000)).toBeNull();
    expect(hostMigration(meta, seats, presence, T + 2_000, 2_000)).toBe('bob');
  });

  it('hands over at once when the host no longer has a seat', () => {
    const withoutHost: DbSeats = { s2: seats.s2, s3: seats.s3 };
    expect(hostMigration(meta, withoutHost, { ...online('bob'), ...online('carol') }, T)).toBe(
      'bob',
    );
  });

  it('does nothing when no one is online to take over', () => {
    expect(hostMigration(meta, seats, offline('alice', T), T + TAKEOVER_MS * 2)).toBeNull();
  });

  it('does nothing before the host has ever been seen', () => {
    expect(hostMigration(meta, seats, online('bob'), T + TAKEOVER_MS * 2)).toBeNull();
  });

  it('does nothing without meta', () => {
    expect(hostMigration(null, seats, online('bob'), T)).toBeNull();
  });
});
