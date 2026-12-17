import { useId } from 'react';
import styles from './BeerMat.module.css';

export interface BeerMatProps {
  className?: string;
}

/** The beer mat under the wastepile; lettering set on the rim with textPath. */
export function BeerMat({ className }: BeerMatProps) {
  const pathId = `mat-rim-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // Two lettering arcs, so the motto reads twice round the rim.
  return (
    <svg
      className={[styles.mat, className ?? ''].filter(Boolean).join(' ')}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Beer mat"
      focusable="false"
    >
      <defs>
        <path id={pathId} d="M100 100m-74 0a74 74 0 1 1 148 0a74 74 0 1 1-148 0" />
      </defs>
      <circle className={styles.disc} cx="100" cy="100" r="96" />
      <circle className={styles.ring} cx="100" cy="100" r="90" strokeWidth="6" />
      <circle className={styles.ring} cx="100" cy="100" r="58" strokeWidth="1.5" />
      <text className={styles.lettering} fontSize="17">
        <textPath href={`#${pathId}`} startOffset="0" textLength={460} lengthAdjust="spacing">
          Shithead · The Snug · Shithead · The Snug ·
        </textPath>
      </text>
    </svg>
  );
}
