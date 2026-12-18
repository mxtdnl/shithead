// Firebase: init, auth, rooms, presence and roles (Session 8). Importing this module loads the
// Firebase SDK: only lazily loaded screens (Room, NewTable) import it. Pure helpers that
// Home needs live in ./types and ./roles, which import no Firebase.
export { ensurePlayer, type Player } from './auth';
export { firebaseOptions, getFirebase, type Firebase } from './firebase';
export { serverNow, trackPresence, watchServerTime } from './presence';
export * from './roles';
export {
  addBot,
  createRoom,
  joinRoom,
  leaveRoom,
  removeBot,
  roomPath,
  seatOf,
  setHost,
  startGame,
  type JoinRefusal,
  type JoinResult,
  type NetContext,
} from './rooms';
export * from './types';

import { ensurePlayer } from './auth';
import { getFirebase } from './firebase';
import type { NetContext } from './rooms';

/** Signs in (anonymously, on first need) as `name` and returns the app's context. */
export async function connect(name: string): Promise<NetContext> {
  const { auth, db } = getFirebase();
  const player = await ensurePlayer(auth, name);
  return { db, ...player };
}
