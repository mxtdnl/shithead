import { Button } from '../Button/Button';
import { HangingSign } from '../PubSign/HangingSign';
import styles from './WinnerSign.module.css';

export interface ShitheadEntry {
  name: string;
  cards: number;
}

export interface WinnerSignProps {
  winnerName: string;
  /** Everyone tied on most cards left; empty if none. */
  shitheads: readonly ShitheadEntry[];
  /** Only the host can call a rematch. */
  isHost: boolean;
  onRematch?: () => void;
  onLeave: () => void;
  className?: string;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "Shithead: Sam (7 cards)"; ties share the line. */
export function shitheadLine(entries: readonly ShitheadEntry[]): string | null {
  const first = entries[0];
  if (!first) return null;
  const cards = `${first.cards} card${first.cards === 1 ? '' : 's'}`;
  return `Shithead: ${joinNames(entries.map((e) => e.name))} (${cards})`;
}

/** The end-of-game sign: "{Name} wins!", the Shithead in chalk, Rematch and Leave. */
export function WinnerSign({
  winnerName,
  shitheads,
  isHost,
  onRematch,
  onLeave,
  className,
}: WinnerSignProps) {
  const line = shitheadLine(shitheads);
  return (
    <HangingSign
      className={[styles.winner, className ?? ''].filter(Boolean).join(' ')}
      boardClassName={styles.board}
      role="group"
      aria-label="Game over"
    >
      <h2 className={styles.headline}>{`${winnerName} wins!`}</h2>
      {line && <p className={styles.chalk}>{line}</p>}
      <div className={styles.actions}>
        {isHost && onRematch && <Button onClick={onRematch}>Rematch</Button>}
        <Button variant="secondary" onClick={onLeave}>
          Leave
        </Button>
      </div>
    </HangingSign>
  );
}
