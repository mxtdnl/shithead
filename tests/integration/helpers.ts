import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, goOffline } from 'firebase/database';
import type { NetContext } from '../../src/net/rooms';

const NS = 'demo-shithead-default-rtdb';
const apps: FirebaseApp[] = [];
let counter = 0;

/** A separate signed-in client (its own app, auth and database connection). */
export async function client(name: string): Promise<NetContext & { app: FirebaseApp }> {
  const app = initializeApp(
    {
      projectId: 'demo-shithead',
      apiKey: 'demo-api-key',
      databaseURL: `https://${NS}.firebaseio.com`,
    },
    `client-${++counter}-${name}`,
  );
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  const { user } = await signInAnonymously(auth);
  return { app, db, uid: user.uid, name };
}

export async function disposeClients() {
  for (const app of apps.splice(0)) {
    goOffline(getDatabase(app));
    await deleteApp(app);
  }
}

/** Admin read, bypassing rules. */
export async function adminGet(path: string): Promise<unknown> {
  const res = await fetch(`http://127.0.0.1:9000/${path}.json?ns=${NS}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return res.json();
}

export async function adminSet(path: string, value: unknown): Promise<void> {
  await fetch(`http://127.0.0.1:9000/${path}.json?ns=${NS}`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer owner' },
    body: JSON.stringify(value),
  });
}

export async function clearDatabase(): Promise<void> {
  await fetch(`http://127.0.0.1:9000/.json?ns=${NS}`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer owner' },
  });
}

/** Polls until `check` passes or the timeout runs out. */
export async function eventually<T>(read: () => Promise<T>, check: (v: T) => boolean, ms = 5_000) {
  const end = Date.now() + ms;
  let last: T = await read();
  while (!check(last)) {
    if (Date.now() > end) throw new Error(`Timed out; last value ${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, 100));
    last = await read();
  }
  return last;
}
