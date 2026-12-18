import { ChevronDown } from 'lucide-react';
import type { Card as CardCode } from '../../engine';
import { Card } from '../cards';
import styles from './SeatPlaque.module.css';

export type Presence = 'online' | 'away' | 'takeover';

/** Seconds a disconnected seat waits before a bot takes over (BUILD_PLAN.md §2). */
export const AWAY_GRACE_SECONDS = 60;

export interface SeatPlaqueProps {
  name: string;
  presence: Presence;
  isBot?: boolean;
  isTurn?: boolean;
  handCount: number;
  downCount: number;
  upcards: readonly CardCode[];
  /** While away: seconds until the landlord takes over. */
  awaySecondsLeft?: number;
  /** The whole wait, for the ring. Default AWAY_GRACE_SECONDS. */
  awayGraceSeconds?: number;
  /** Which way the turn pointer faces: towards the table centre. */
  pointer?: 'down' | 'up' | 'left' | 'right';
  /** Phone layout: a narrow plaque for the opponents' row (DESIGN_STYLE.md §2.1). */
  compact?: boolean;
  className?: string;
}

/** The presence line (DESIGN_STYLE.md §13). */
export function presenceLabel(presence: Presence, name: string): string {
  switch (presence) {
    case 'online':
      return 'At the table';
    case 'away':
      return 'Stepped outside';
    case 'takeover':
      return `The landlord's playing for ${name}`;
  }
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function AwayTimer({ secondsLeft, total }: { secondsLeft: number; total: number }) {
  const r = 8;
  const circumference = 2 * Math.PI * r;
  const fraction = Math.max(0, Math.min(1, secondsLeft / Math.max(1, total)));
  return (
    <>
      <svg className={styles.timer} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <circle className={styles.timerTrack} cx="10" cy="10" r={r} fill="none" strokeWidth="2.5" />
        <circle
          className={styles.timerArc}
          cx="10"
          cy="10"
          r={r}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
        />
      </svg>
      <span className="visually-hidden">{`${Math.ceil(secondsLeft)} seconds before the landlord steps in`}</span>
    </>
  );
}

/** A player's seat: name, presence, counts, upcards and turn (DESIGN_STYLE.md §9). */
export function SeatPlaque({
  name,
  presence,
  isBot = false,
  isTurn = false,
  handCount,
  downCount,
  upcards,
  awaySecondsLeft,
  awayGraceSeconds = AWAY_GRACE_SECONDS,
  pointer = 'down',
  compact = false,
  className,
}: SeatPlaqueProps) {
  const label = presenceLabel(presence, name);
  const classes = [
    styles.plaque,
    styles[presence],
    isTurn ? styles.turn : '',
    compact ? styles.compact : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      className={classes}
      aria-label={`${name}'s seat`}
      data-presence={presence}
      data-turn={isTurn || undefined}
    >
      <div className={styles.nameplate}>
        <span className={styles.name}>{name}</span>
        {isBot && <span className={styles.badge}>Bot</span>}
      </div>
      {isTurn && <p className={styles.round}>{`${name}'s round`}</p>}
      <div className={styles.meta}>
        <span className={styles.presence} title={compact ? label : undefined}>
          <span className={styles.dot} aria-hidden="true" />
          <span className={compact ? 'visually-hidden' : undefined}>{label}</span>
          {presence === 'away' && awaySecondsLeft !== undefined && (
            <AwayTimer secondsLeft={awaySecondsLeft} total={awayGraceSeconds} />
          )}
        </span>
        <span className={styles.counts}>
          {compact ? (
            <>
              <span aria-hidden="true">{`Hand ${handCount}`}</span>
              <span aria-hidden="true">{`Down ${downCount}`}</span>
            </>
          ) : (
            <span aria-hidden="true">{`Hand ${handCount} · Down ${downCount}`}</span>
          )}
          <span className="visually-hidden">{`${plural(handCount, 'card')} in hand, ${downCount} face down`}</span>
        </span>
      </div>
      <ul className={styles.upcards} aria-label="Upcards" data-zone="up">
        {upcards.map((card) => (
          <li key={card}>
            <Card card={card} size="opponent" />
          </li>
        ))}
      </ul>
      {isTurn && (
        <ChevronDown
          className={`${styles.pointer} ${styles[`pointer-${pointer}`]}`}
          strokeWidth={2.25}
          aria-hidden="true"
        />
      )}
    </section>
  );
}
