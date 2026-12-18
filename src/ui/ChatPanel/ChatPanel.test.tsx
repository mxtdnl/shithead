import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BANTER, type ChatMessage } from '../../state';
import { ChatPanel, SEND_FAILED } from './ChatPanel';
import { countUnread, useUnread } from './unread';

const m = (id: string, uid: string, text: string, name = uid === 'me' ? 'Me' : 'Sam') => ({
  id,
  uid,
  name,
  text,
  ts: 1,
});

describe('ChatPanel', () => {
  it('sends the trimmed message and clears the box', async () => {
    const onSend = vi.fn();
    render(<ChatPanel messages={[]} myUid="me" onSend={onSend} />);
    const box = screen.getByLabelText('Message');
    await userEvent.type(box, '  Evening all  {Enter}');
    expect(onSend).toHaveBeenCalledWith('Evening all');
    expect(box).toHaveValue('');
  });

  it('will not send an empty or blank message', async () => {
    const onSend = vi.fn();
    render(<ChatPanel messages={[]} myUid="me" onSend={onSend} />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Message'), '   {Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('counts down the characters left and stops at 200', async () => {
    render(<ChatPanel messages={[]} myUid="me" onSend={vi.fn()} />);
    expect(screen.getByText('200 of 200 characters left')).toBeInTheDocument();
    const box = screen.getByLabelText('Message');
    await userEvent.type(box, 'Ouch');
    expect(screen.getByText('196 of 200 characters left')).toBeInTheDocument();
    expect(box).toHaveAttribute('maxLength', '200');
  });

  it('sends a banter chip at once', async () => {
    const onSend = vi.fn();
    render(<ChatPanel messages={[]} myUid="me" onSend={onSend} />);
    const chips = screen.getByRole('group', { name: 'Banter' });
    expect(chips.querySelectorAll('button')).toHaveLength(BANTER.length);
    await userEvent.click(screen.getByRole('button', { name: 'Nice burn' }));
    expect(onSend).toHaveBeenCalledWith('Nice burn');
  });

  it('puts the message back and says so when sending fails', async () => {
    const onSend = vi.fn(() => Promise.reject(new Error('denied')));
    render(<ChatPanel messages={[]} myUid="me" onSend={onSend} />);
    const box = screen.getByLabelText('Message');
    await userEvent.type(box, 'Hello{Enter}');
    expect(await screen.findByText(SEND_FAILED)).toBeInTheDocument();
    expect(box).toHaveValue('Hello');
  });

  it('renders messages as plain text, own ones marked', () => {
    const messages = [
      m('a', 'u2', '<img src=x onerror=alert(1)> https://example.com'),
      m('b', 'me', 'Cheers!'),
    ];
    const { container } = render(<ChatPanel messages={messages} myUid="me" onSend={vi.fn()} />);
    const log = screen.getByRole('log', { name: 'Chat messages' });
    expect(log).toHaveTextContent('<img src=x onerror=alert(1)> https://example.com');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    const notes = log.querySelectorAll('li');
    expect(notes[0]).not.toHaveAttribute('data-own');
    expect(notes[0]).toHaveTextContent('Sam');
    expect(notes[1]).toHaveAttribute('data-own', 'true');
    expect(notes[1]).toHaveTextContent('You: Cheers!');
  });

  it('follows new messages, unless you have scrolled up to read back', () => {
    const first = [m('a', 'u2', 'one')];
    const { rerender } = render(<ChatPanel messages={first} myUid="me" onSend={vi.fn()} />);
    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: 200 });

    rerender(<ChatPanel messages={[...first, m('b', 'u2', 'two')]} myUid="me" onSend={vi.fn()} />);
    expect(log.scrollTop).toBe(1000);

    // Read back: scroll to the top.
    log.scrollTop = 0;
    act(() => {
      log.dispatchEvent(new Event('scroll'));
    });
    const third = [...first, m('b', 'u2', 'two'), m('c', 'u2', 'three')];
    rerender(<ChatPanel messages={third} myUid="me" onSend={vi.fn()} />);
    expect(log.scrollTop).toBe(0);
    expect(screen.getByRole('button', { name: 'New messages' })).toBeInTheDocument();

    // Your own message always brings you back down.
    rerender(<ChatPanel messages={[...third, m('d', 'me', 'mine')]} myUid="me" onSend={vi.fn()} />);
    expect(log.scrollTop).toBe(1000);
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull();
  });
});

describe('unread', () => {
  const list = [m('a', 'u2', '1'), m('b', 'me', '2'), m('c', 'u2', '3')];

  it('counts others’ messages after the last one read', () => {
    expect(countUnread(list, 'me', null)).toBe(2);
    expect(countUnread(list, 'me', 'a')).toBe(1);
    expect(countUnread(list, 'me', 'c')).toBe(0);
  });

  it('treats the first load as read, counts arrivals while hidden, clears when shown', () => {
    const { result, rerender } = renderHook(
      ({ messages, visible }: { messages: ChatMessage[] | null; visible: boolean }) =>
        useUnread(messages, 'me', visible),
      { initialProps: { messages: null as ChatMessage[] | null, visible: false } },
    );
    expect(result.current).toBe(0);
    rerender({ messages: list, visible: false });
    expect(result.current).toBe(0);
    rerender({ messages: [...list, m('d', 'u2', '4'), m('e', 'me', '5')], visible: false });
    expect(result.current).toBe(1);
    rerender({ messages: [...list, m('d', 'u2', '4'), m('e', 'me', '5')], visible: true });
    expect(result.current).toBe(0);
    rerender({ messages: [...list, m('d', 'u2', '4'), m('e', 'me', '5')], visible: false });
    expect(result.current).toBe(0);
  });
});
