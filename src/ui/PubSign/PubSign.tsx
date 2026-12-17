import { HangingSign } from './HangingSign';
import styles from './PubSign.module.css';

export interface PubSignProps {
  /** Heading level of the wordmark; the Home screen uses it as its h1. */
  level?: 1 | 2;
  className?: string;
}

/** The "Shithead" wordmark in brass on a hanging pub sign (DESIGN_STYLE.md §4). */
export function PubSign({ level = 1, className }: PubSignProps) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <HangingSign className={className}>
      <Heading className={styles.wordmark}>Shithead</Heading>
    </HangingSign>
  );
}
