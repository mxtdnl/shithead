// Presence and server time (BUILD_PLAN.md §3.6).
import { onDisconnect, onValue, ref, serverTimestamp, set, type Database } from 'firebase/database';
import { roomPath } from './rooms';

/**
 * Tracks your presence in a room. On every connect (.info/connected true): register
 * onDisconnect().update({ online: false, lastChanged }), then write online: true.
 * Returns a function that stops tracking and cancels the onDisconnect.
 */
export function trackPresence(
  db: Database,
  code: string,
  uid: string,
  onError?: (error: unknown) => void,
): () => void {
  const presenceRef = ref(db, roomPath(code, `presence/${uid}`));
  let stopped = false;
  const unsubscribe = onValue(ref(db, '.info/connected'), (snap) => {
    if (snap.val() !== true || stopped) return;
    onDisconnect(presenceRef)
      .update({ online: false, lastChanged: serverTimestamp() })
      .then(() => {
        if (stopped) return;
        return set(presenceRef, { online: true, lastChanged: serverTimestamp() });
      })
      .catch((error: unknown) => onError?.(error));
  });
  return () => {
    stopped = true;
    unsubscribe();
    onDisconnect(presenceRef)
      .cancel()
      .catch(() => undefined);
  };
}

const offsets = new WeakMap<Database, number>();
const watched = new WeakSet<Database>();

/** Starts following .info/serverTimeOffset for this database (idempotent). */
export function watchServerTime(db: Database): void {
  if (watched.has(db)) return;
  watched.add(db);
  onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
    const offset = snap.val();
    offsets.set(db, typeof offset === 'number' ? offset : 0);
  });
}

/** The server's clock: local time plus .info/serverTimeOffset. */
export function serverNow(db: Database, localNow: number = Date.now()): number {
  watchServerTime(db);
  return localNow + (offsets.get(db) ?? 0);
}
