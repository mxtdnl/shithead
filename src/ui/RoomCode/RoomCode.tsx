import { Link2, Share2 } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '../IconButton/IconButton';
import styles from './RoomCode.module.css';

export interface RoomCodeProps {
  /** Four letters. Shown uppercase. */
  code: string;
  /** Link to share; defaults to this site's /room/{code}. */
  url?: string;
  /** Draws its own chalkboard; the Chalkboard passes false. */
  framed?: boolean;
  className?: string;
}

function canShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** The room code in chalk, with a share / copy-link button (DESIGN_STYLE.md §9). */
export function RoomCode({ code, url, framed = true, className }: RoomCodeProps) {
  const [status, setStatus] = useState('');
  const upper = code.toUpperCase();
  const share = canShare();

  async function handleClick() {
    const link = url ?? `${window.location.origin}/room/${upper}`;
    try {
      if (canShare()) {
        await navigator.share({
          title: 'Shithead',
          text: `Pull up a chair — table ${upper}`,
          url: link,
        });
        setStatus('');
      } else {
        await navigator.clipboard.writeText(link);
        setStatus('Link copied');
      }
    } catch (error) {
      // Dismissing the share sheet is not an error.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setStatus('Could not copy the link');
    }
  }

  return (
    <div
      className={[styles.roomCode, framed ? styles.framed : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      <span className={styles.caption} id={`room-code-${upper}`}>
        Room code
      </span>
      <div className={styles.row}>
        <span
          className={styles.code}
          aria-labelledby={`room-code-${upper}`}
          data-testid="room-code"
        >
          {upper}
        </span>
        <IconButton
          label={share ? `Share link to table ${upper}` : `Copy link to table ${upper}`}
          icon={
            share ? (
              <Share2 strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Link2 strokeWidth={1.75} aria-hidden="true" />
            )
          }
          onClick={handleClick}
        />
      </div>
      <p className={styles.status} role="status">
        {status}
      </p>
    </div>
  );
}
