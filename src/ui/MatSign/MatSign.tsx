import { useId } from 'react';
import { HearthFlameIcon } from '../icons';
import styles from './MatSign.module.css';

export interface MatSignProps {
  className?: string;
}

/**
 * The Home wordmark: "Shithead" printed on a beer mat, with the tagline set
 * round the rim (DESIGN_STYLE.md §4). The rim lettering is decorative; the
 * tagline is repeated as hidden text so screen readers hear it once.
 */
export function MatSign({ className }: MatSignProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const top = `mat-top-${id}`;
  const bottom = `mat-bottom-${id}`;
  return (
    <header className={[styles.mat, className ?? ''].filter(Boolean).join(' ')}>
      <svg className={styles.rim} viewBox="0 0 300 300" aria-hidden="true" focusable="false">
        <defs>
          <path id={top} d="M40 150a110 110 0 0 1 220 0" />
          <path id={bottom} d="M52 150a98 98 0 0 0 196 0" />
        </defs>
        <circle className={styles.disc} cx="150" cy="150" r="148" />
        <circle className={styles.ring} cx="150" cy="150" r="140" strokeWidth="8" />
        <circle className={styles.ring} cx="150" cy="150" r="131" strokeWidth="2" />
        <text className={styles.lettering} fontSize="13">
          <textPath href={`#${top}`} startOffset="50%" textAnchor="middle">
            THE CARD GAME
          </textPath>
        </text>
        <text className={styles.lettering} fontSize="13">
          <textPath href={`#${bottom}`} startOffset="50%" textAnchor="middle">
            PLAYED BY THE FIRE
          </textPath>
        </text>
      </svg>
      <HearthFlameIcon className={styles.flame} />
      <h1 className={styles.wordmark}>Shithead</h1>
      <p className="visually-hidden">The card game, played by the fire.</p>
    </header>
  );
}
