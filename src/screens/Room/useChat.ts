import { useCallback, useEffect, useState } from 'react';
import { sendChat, watchChat, type ChatMessage, type NetContext } from '../../net';

export interface RoomChat {
  /** Oldest first; null until the first load. */
  messages: ChatMessage[] | null;
  myUid: string;
  /** Rejects when the database refuses the message. */
  send: (text: string) => Promise<void>;
}

/** The room's last 100 messages and a way to add one. */
export function useChat(ctx: NetContext, code: string): RoomChat {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);

  useEffect(() => {
    return watchChat(ctx.db, code, setMessages);
  }, [ctx.db, code]);

  const send = useCallback(
    async (text: string) => {
      const sent = await sendChat(ctx, code, text);
      if (!sent) throw new Error('Empty or too long');
    },
    [ctx, code],
  );

  return { messages, myUid: ctx.uid, send };
}
