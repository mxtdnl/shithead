import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sendChat, watchChat } from '../../src/net/chat';
import type { ChatMessage } from '../../src/net/chatText';
import { createRoom, joinRoom } from '../../src/net/rooms';
import { adminGet, adminSet, clearDatabase, client, disposeClients } from './helpers';

beforeAll(async () => {
  await clearDatabase();
});

afterEach(async () => {
  await disposeClients();
});

afterAll(async () => {
  await clearDatabase();
});

/** Resolves with the first list of messages that passes `check`. */
function waitForChat(
  db: Parameters<typeof watchChat>[0],
  code: string,
  check: (messages: ChatMessage[]) => boolean,
): Promise<ChatMessage[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for chat')), 5_000);
    const stop = watchChat(
      db,
      code,
      (messages) => {
        if (!check(messages)) return;
        clearTimeout(timer);
        setTimeout(() => stop());
        resolve(messages);
      },
      reject,
    );
  });
}

describe('chat', () => {
  it('delivers a message from one member to another, trimmed, with a server timestamp', async () => {
    const alice = await client('Alice');
    const bob = await client('Bob');
    const code = await createRoom(alice);
    await joinRoom(bob, code);

    const before = Date.now();
    expect(await sendChat(alice, code, '  Evening all  ')).toBe(true);
    const messages = await waitForChat(bob.db, code, (m) => m.length === 1);
    expect(messages[0]).toMatchObject({ uid: alice.uid, name: 'Alice', text: 'Evening all' });
    expect(messages[0]?.ts).toBeGreaterThanOrEqual(before - 60_000);
  });

  it('writes nothing for an empty or over-long message', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    expect(await sendChat(alice, code, '   ')).toBe(false);
    expect(await sendChat(alice, code, 'x'.repeat(201))).toBe(false);
    expect(await adminGet(`rooms/${code}/chat`)).toBeNull();
  });

  it('refuses a message from someone who is not at the table', async () => {
    const alice = await client('Alice');
    const carol = await client('Carol');
    const code = await createRoom(alice);
    await expect(sendChat(carol, code, 'Let me in')).rejects.toThrow(/permission/i);
  });

  it('follows only the last 100 messages, oldest first', async () => {
    const alice = await client('Alice');
    const code = await createRoom(alice);
    const chat = Object.fromEntries(
      Array.from({ length: 110 }, (_, i) => [
        `m${String(i).padStart(3, '0')}`,
        { uid: alice.uid, name: 'Alice', text: `#${i}`, ts: i },
      ]),
    );
    await adminSet(`rooms/${code}/chat`, chat);
    const messages = await waitForChat(alice.db, code, (m) => m.length > 0);
    expect(messages).toHaveLength(100);
    expect(messages[0]?.text).toBe('#10');
    expect(messages[99]?.text).toBe('#109');
  });
});
