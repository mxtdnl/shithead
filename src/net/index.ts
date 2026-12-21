// Firebase: init, auth, rooms, presence and roles (Session 8). Importing this module loads the
// Firebase SDK: only lazily loaded screens (Room, NewTable) import it. Pure helpers that
// Home needs live in ./types and ./roles, which import no Firebase.
export { ensurePlayer, type Player } from './auth';
export { firebaseOptions, getFirebase, type Firebase } from './firebase';
export * from './config';
export { serverNow, trackPresence, watchConnection, watchServerTime } from './presence';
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
  type JoinRefusal,
  type JoinResult,
  type NetContext,
} from './rooms';
export * from './types';
export * from './results';
export {
  parseGame,
  recordResults,
  setController,
  startGame,
  STALE_MESSAGE,
  submitMove,
  watchReclaim,
  watchRoom,
  type DbRoomGame,
  type MoveResult,
  type RecordInput,
  type RoomHandlers,
  type StartGameOptions,
  type StartResult,
  type SubmitMoveOptions,
} from './game';
export { startReferee, type RefereeOptions } from './referee';
export { sendChat, watchChat } from './chat';
export * from './chatText';

import { ensurePlayer } from './auth';
import { getFirebase } from './firebase';
import type { NetContext } from './rooms';

/** Signs in (anonymously, on first need) as `name` and returns the app's context. */
export async function connect(name: string): Promise<NetContext> {
  const { auth, db } = getFirebase();
  const player = await ensurePlayer(auth, name);
  return { db, ...player };
}
