import { ArrowDown, Send } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { BANTER, chatCharsLeft, cleanChatText, MAX_CHAT, type ChatMessage } from '../../state';
import { Button } from '../Button/Button';
import { TextInput } from '../TextInput/TextInput';
import styles from './ChatPanel.module.css';

export interface ChatPanelProps {
  /** Oldest first; null until the first load. */
  messages: readonly ChatMessage[] | null;
  myUid: string;
  /** Sends one message (already trimmed and 1–200 characters). Reject to report a failure. */
  onSend: (text: string) => unknown;
  /**
   * rail: a fixed-height log (tablet drawer); fill: the log takes the height its container
   * gives the panel (desktop rail); sheet: a taller log for the phone sheet.
   */
  variant?: 'rail' | 'fill' | 'sheet';
}

/** Scrolled within this many pixels of the bottom counts as at the bottom. */
const STICK_PX = 24;

export const SEND_FAILED = 'Couldn’t send that. Try again.';

/** Paper notes on oak: the room's chat, banter chips and a 200-character box (DESIGN_STYLE.md §9). */
export function ChatPanel({ messages, myUid, onSend, variant = 'rail' }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [hasNew, setHasNew] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const forceScroll = useRef(false);
  const seen = useRef<string | null>(null);

  const scrollToEnd = useCallback(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
    stuck.current = true;
    setHasNew(false);
  }, []);

  // Follow new messages unless the reader has scrolled up to read back.
  useLayoutEffect(() => {
    const last = messages?.[messages.length - 1];
    if (!last || last.id === seen.current) return;
    const first = seen.current === null;
    seen.current = last.id;
    if (first || stuck.current || forceScroll.current || last.uid === myUid) {
      forceScroll.current = false;
      scrollToEnd();
    } else {
      setHasNew(true);
    }
  }, [messages, myUid, scrollToEnd]);

  const onScroll = () => {
    const log = logRef.current;
    if (!log) return;
    stuck.current = log.scrollHeight - log.scrollTop - log.clientHeight <= STICK_PX;
    if (stuck.current) setHasNew(false);
  };

  const send = (text: string, restore?: string) => {
    setError(undefined);
    forceScroll.current = true;
    Promise.resolve()
      .then(() => onSend(text))
      .catch(() => {
        setError(SEND_FAILED);
        if (restore !== undefined) setDraft((d) => d || restore);
      });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = cleanChatText(draft);
    if (text === null) return;
    setDraft('');
    send(text, draft);
  };

  const left = chatCharsLeft(draft);
  const canSend = cleanChatText(draft) !== null;

  return (
    <div className={[styles.panel, styles[variant]].join(' ')}>
      <div className={styles.logWrap}>
        <div
          ref={logRef}
          className={styles.log}
          role="log"
          aria-label="Chat messages"
          // Keyboard users can scroll the log.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          onScroll={onScroll}
        >
          {messages && messages.length > 0 ? (
            <ol className={styles.list}>
              {messages.map((m) => {
                const own = m.uid === myUid;
                return (
                  <li
                    key={m.id}
                    className={[styles.note, own ? styles.own : ''].filter(Boolean).join(' ')}
                    data-own={own || undefined}
                  >
                    <span className={own ? 'visually-hidden' : styles.name}>
                      {own ? 'You' : m.name}
                      <span className="visually-hidden">: </span>
                    </span>
                    <span className={styles.text}>{m.text}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className={styles.empty}>{messages ? 'Quiet in here. Say hello.' : 'Loading…'}</p>
          )}
        </div>
        {hasNew && (
          <button type="button" className={styles.newMessages} onClick={scrollToEnd}>
            <ArrowDown aria-hidden="true" strokeWidth={1.75} />
            New messages
          </button>
        )}
      </div>

      <div className={styles.chips} role="group" aria-label="Banter">
        {BANTER.map((line) => (
          <button key={line} type="button" className={styles.chip} onClick={() => send(line)}>
            {line}
          </button>
        ))}
      </div>

      <form className={styles.form} onSubmit={submit} noValidate>
        <TextInput
          label="Message"
          name="message"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={MAX_CHAT}
          value={draft}
          hint={`${left} of ${MAX_CHAT} characters left`}
          error={error}
          className={styles.field}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(undefined);
          }}
        />
        <Button type="submit" disabled={!canSend} aria-label="Send" className={styles.send}>
          <Send aria-hidden="true" strokeWidth={1.75} />
        </Button>
      </form>
    </div>
  );
}
