// Room chat over the Realtime Database (BUILD_PLAN.md §3.4, §3.5).
import {
  limitToLast,
  onValue,
  orderByKey,
  push,
  query,
  ref,
  serverTimestamp,
  set,
  type Database,
} from 'firebase/database';
import { CHAT_HISTORY, cleanChatText, parseChat, type ChatMessage } from './chatText';
import { roomPath, type NetContext } from './rooms';

/**
 * Sends a message as you. The text is trimmed and must be 1–200 characters; returns false
 * (and writes nothing) when it is not. Rejects if the database refuses the write.
 */
export async function sendChat(ctx: NetContext, code: string, input: string): Promise<boolean> {
  const text = cleanChatText(input);
  if (text === null) return false;
  const messageRef = push(ref(ctx.db, roomPath(code, 'chat')));
  await set(messageRef, { uid: ctx.uid, name: ctx.name, text, ts: serverTimestamp() });
  return true;
}

/** Follows the last CHAT_HISTORY messages, oldest first. Returns an unsubscribe function. */
export function watchChat(
  db: Database,
  code: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(ref(db, roomPath(code, 'chat')), orderByKey(), limitToLast(CHAT_HISTORY));
  return onValue(
    q,
    (snap) => onMessages(parseChat(snap.val())),
    (error) => onError?.(error),
  );
}
