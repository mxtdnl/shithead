import { readFileSync } from 'node:fs';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { get, ref, set } from 'firebase/database';
import { afterAll, beforeAll, describe, it } from 'vitest';

// Session 1 ships fully locked rules. Session 8 replaces this file with the
// full BUILD_PLAN.md §3.5 access matrix.
let env: RulesTestEnvironment;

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

afterAll(async () => {
  await env?.cleanup();
});

describe('locked database rules', () => {
  it('denies unauthenticated reads and writes', async () => {
    const db = env.unauthenticatedContext().database();
    await assertFails(get(ref(db, 'rooms/ABCD')));
    await assertFails(set(ref(db, 'rooms/ABCD/meta'), { hostUid: 'x' }));
  });

  it('denies signed-in reads and writes', async () => {
    const db = env.authenticatedContext('alice').database();
    await assertFails(get(ref(db, '/')));
    await assertFails(set(ref(db, 'rooms/ABCD/meta'), { hostUid: 'alice' }));
  });
});
