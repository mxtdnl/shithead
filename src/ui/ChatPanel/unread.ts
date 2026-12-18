import { useState } from 'react';
import type { ChatMessage } from '../../state';

/** Others' messages after `readId` (push ids sort in sending order); all of them if null. */
export function countUnread(
  messages: readonly ChatMessage[],
  myUid: string,
  readId: string | null,
): number {
  return messages.filter((m) => m.uid !== myUid && (readId === null || m.id > readId)).length;
}

/**
 * How many messages arrived while the chat was out of sight. The history that is there when
 * the chat first loads counts as read; while `visible`, everything is read.
 * `messages` is null until the first load.
 */
export function useUnread(
  messages: readonly ChatMessage[] | null,
  myUid: string,
  visible: boolean,
): number {
  const latest =
    messages && messages.length > 0 ? (messages[messages.length - 1]?.id ?? null) : null;
  // undefined: not loaded yet.
  const [readId, setReadId] = useState<string | null | undefined>(() =>
    messages ? latest : undefined,
  );
  if (messages && (readId === undefined || (visible && latest !== readId))) {
    setReadId(latest);
  }
  if (!messages || readId === undefined || visible) return 0;
  return countUnread(messages, myUid, readId);
}
