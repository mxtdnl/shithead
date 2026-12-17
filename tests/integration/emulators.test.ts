import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Smoke test that the client SDK can reach the emulators. Session 8 adds the
// room, seat and presence flows (BUILD_PLAN.md §3.8).
let app: FirebaseApp;

beforeAll(() => {
  app = initializeApp(
    {
      projectId: 'demo-shithead',
      apiKey: 'demo-api-key',
      databaseURL: 'http://127.0.0.1:9000/?ns=demo-shithead-default-rtdb',
    },
    'integration-smoke',
  );
});

afterAll(async () => {
  await deleteApp(app);
});

describe('emulator connectivity', () => {
  it('signs in anonymously against the Auth emulator', async () => {
    const auth = getAuth(app);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const { user } = await signInAnonymously(auth);
    expect(user.isAnonymous).toBe(true);
    expect(user.uid).toMatch(/\S+/);
  });
});
