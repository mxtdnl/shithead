// Chat messages: shapes and validation (BUILD_PLAN.md §3.4). No Firebase imports here, so the
// chat panel and its tests can use these without loading the SDK.

/** The most characters in one message (the rules allow 1–200). */
export const MAX_CHAT = 200;
/** How many of the latest messages the table shows. */
export const CHAT_HISTORY = 100;

/** Banter chips (DESIGN_STYLE.md §13): one tap sends them. */
export const BANTER = [
  'Cheers!',
  'Your round',
  'Nice burn',
  'Ouch',
  'Last orders!',
  'Don’t be the shithead',
  'Well played',
  'Hurry up, the fire’s dying',
] as const;

/** One message as the table shows it. */
export interface ChatMessage {
  /** The push id: messages sort by it. */
  id: string;
  uid: string;
  name: string;
  text: string;
  ts: number;
}

/** A message as stored at rooms/{code}/chat/{pushId}. */
export interface DbChatMessage {
  uid: string;
  name: string;
  text: string;
  ts: number;
}

/** The text trimmed; null when it is empty or longer than MAX_CHAT. */
export function cleanChatText(input: string): string | null {
  const text = input.trim();
  return text.length >= 1 && text.length <= MAX_CHAT ? text : null;
}

/** Characters left for the counter, measured on the trimmed text (may be negative). */
export function chatCharsLeft(input: string): number {
  return MAX_CHAT - input.trim().length;
}

function isMessage(value: unknown): value is DbChatMessage {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.uid === 'string' &&
    typeof v.name === 'string' &&
    typeof v.text === 'string' &&
    typeof v.ts === 'number'
  );
}

/** The chat node as a list sorted by push id, malformed entries dropped, the last `limit` kept. */
export function parseChat(value: unknown, limit: number = CHAT_HISTORY): ChatMessage[] {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as Record<string, unknown>)
    .filter((entry): entry is [string, DbChatMessage] => isMessage(entry[1]))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(-limit)
    .map(([id, m]) => ({ id, uid: m.uid, name: m.name, text: m.text, ts: m.ts }));
}
