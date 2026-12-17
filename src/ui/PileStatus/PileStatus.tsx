import type { PileRequirement } from '../../engine';
import styles from './PileStatus.module.css';
import { pileStatusText } from './pileStatusText';

export interface PileStatusProps {
  requirement: PileRequirement;
  className?: string;
}

/** States what the next play must beat, in words, always (DESIGN_STYLE.md §8.5). */
export function PileStatus({ requirement, className }: PileStatusProps) {
  return (
    <p className={[styles.plaque, className ?? ''].filter(Boolean).join(' ')} aria-live="polite">
      <span className={styles.screw} aria-hidden="true" />
      <span>{pileStatusText(requirement)}</span>
      <span className={styles.screw} aria-hidden="true" />
    </p>
  );
}
