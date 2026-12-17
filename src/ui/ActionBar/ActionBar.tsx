import type { Rank } from '../../engine';
import { Button } from '../Button/Button';
import { RANK_WORDS } from '../PileStatus/pileStatusText';
import styles from './ActionBar.module.css';

export interface Selection {
  count: number;
  rank: Rank;
}

export interface ActionBarProps {
  /** The cards chosen to play, all of one rank; null when nothing is selected. */
  selection: Selection | null;
  /** True when the selection is a legal play. */
  canPlay: boolean;
  /** False when the pile is empty. */
  canPickUp: boolean;
  onPlay: () => void;
  onPickUp: () => void;
  className?: string;
}

/** "Play", "Play 9", "Play 2 × 9". */
export function playLabel(selection: Selection | null): string {
  if (!selection || selection.count === 0) return 'Play';
  const rank = RANK_WORDS[selection.rank];
  return selection.count === 1 ? `Play ${rank}` : `Play ${selection.count} × ${rank}`;
}

/** Play and Pick up, with the selection summary on the Play button. */
export function ActionBar({
  selection,
  canPlay,
  canPickUp,
  onPlay,
  onPickUp,
  className,
}: ActionBarProps) {
  return (
    <div
      className={[styles.bar, className ?? ''].filter(Boolean).join(' ')}
      role="group"
      aria-label="Actions"
    >
      <Button variant="primary" disabled={!canPlay || !selection} onClick={onPlay}>
        {playLabel(selection)}
      </Button>
      <Button variant="secondary" disabled={!canPickUp} onClick={onPickUp}>
        Pick up
      </Button>
    </div>
  );
}
