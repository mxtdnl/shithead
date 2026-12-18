import { describe, expect, it } from 'vitest';
import { BANTER, chatCharsLeft, cleanChatText, MAX_CHAT, parseChat } from './chatText';

describe('cleanChatText', () => {
  it('trims and accepts 1–200 characters', () => {
    expect(cleanChatText('  Cheers!  ')).toBe('Cheers!');
    expect(cleanChatText('x')).toBe('x');
    expect(cleanChatText('x'.repeat(MAX_CHAT))).toBe('x'.repeat(200));
  });

  it('refuses empty, blank and over-long messages', () => {
    expect(cleanChatText('')).toBeNull();
    expect(cleanChatText('   \n\t ')).toBeNull();
    expect(cleanChatText('x'.repeat(201))).toBeNull();
  });

  it('measures the limit after trimming', () => {
    expect(cleanChatText(`  ${'x'.repeat(200)}  `)).toBe('x'.repeat(200));
    expect(chatCharsLeft(`  ${'x'.repeat(10)}  `)).toBe(190);
    expect(chatCharsLeft('x'.repeat(205))).toBe(-5);
  });

  it('keeps markup as plain text', () => {
    expect(cleanChatText('<b>hi</b>')).toBe('<b>hi</b>');
  });

  it('accepts every banter chip', () => {
    for (const line of BANTER) expect(cleanChatText(line)).toBe(line);
  });
});

describe('parseChat', () => {
  const msg = (text: string, uid = 'u1') => ({ uid, name: 'Sam', text, ts: 1 });

  it('sorts by push id and drops malformed entries', () => {
    expect(
      parseChat({ b: msg('second'), a: msg('first'), c: { uid: 'x' }, d: 'junk' }).map(
        (m) => m.text,
      ),
    ).toEqual(['first', 'second']);
    expect(parseChat(null)).toEqual([]);
  });

  it('keeps the last `limit` messages', () => {
    const value = Object.fromEntries(
      Array.from({ length: 120 }, (_, i) => [`m${String(i).padStart(3, '0')}`, msg(`${i}`)]),
    );
    const list = parseChat(value);
    expect(list).toHaveLength(100);
    expect(list[0]?.text).toBe('20');
    expect(list[99]).toEqual({ id: 'm119', uid: 'u1', name: 'Sam', text: '119', ts: 1 });
  });
});
