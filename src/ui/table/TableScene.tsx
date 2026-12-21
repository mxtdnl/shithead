import { useRef, type ReactNode } from 'react';
import type { Card as CardCode, PileRequirement } from '../../engine';
import { Hearth } from '../hearth/Hearth';
import { useCardMotion } from '../motion/useCardMotion';
import type { MotionCue } from '../motion/choreography';
import { PileStatus } from '../PileStatus/PileStatus';
import { SeatPlaque, type Presence } from '../SeatPlaque/SeatPlaque';
import { layoutSeats, type Breakpoint, type SeatPosition } from './layoutSeats';
import { Stock } from './Stock';
import { useBreakpoint } from './useBreakpoint';
import { Wastepile } from './Wastepile';
import styles from './TableScene.module.css';

export interface SceneSeat {
  name: string;
  presence: Presence;
  isBot?: boolean;
  handCount: number;
  downCount: number;
  upcards: readonly CardCode[];
  awaySecondsLeft?: number;
  /** The whole wait before a takeover, for the ring timer. */
  awayGraceSeconds?: number;
}

export interface TableSceneProps {
  /** Every seat, in clockwise turn order. */
  seats: readonly SceneSeat[];
  /** Index into `seats` of the player looking at the table: always drawn at the bottom. */
  viewerSeat: number;
  /** Index of the seat whose round it is, if any. */
  turnSeat?: number | null;
  stockCount: number;
  /** Bottom first: the last card is the top. */
  pile: readonly CardCode[];
  requirement: PileRequirement;
  burnedCount: number;
  /**
   * The viewer's own cards. Mark containers with data-zone="down" | "up" | "hand"
   * so the motion layer knows where cards are going.
   */
  viewer?: ReactNode;
  /** What produced the current state; animated once per cue id. */
  cue?: MotionCue | null;
  /** Overrides the breakpoint taken from the window width. */
  breakpoint?: Breakpoint;
  /** Record the fire's frame times (styleguide performance check). */
  measureHearth?: boolean;
  className?: string;
}

/**
 * The snug: panelled wall, the fire, and the oak table with the stock,
 * the wastepile on its beer mat, the pile-status plaque and a seat for
 * everyone (DESIGN_STYLE.md §2).
 */
export function TableScene({
  seats,
  viewerSeat,
  turnSeat = null,
  stockCount,
  pile,
  requirement,
  burnedCount,
  viewer,
  cue,
  breakpoint,
  measureHearth = false,
  className,
}: TableSceneProps) {
  const auto = useBreakpoint();
  const bp = breakpoint ?? auto;
  const rootRef = useRef<HTMLElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  useCardMotion(rootRef, layerRef, cue);

  const positions = layoutSeats(seats.length, viewerSeat, bp);
  const opponents = positions.filter((p) => p.slot !== 'bottom');

  const plaque = (pos: SeatPosition) => {
    const seat = seats[pos.seat];
    if (!seat) return null;
    return (
      <div
        key={pos.seat}
        className={styles.seat}
        data-slot={pos.slot}
        data-seat-anchor={pos.seat}
        style={pos.slot === 'row' ? undefined : { gridArea: pos.slot }}
      >
        <SeatPlaque
          name={seat.name}
          presence={seat.presence}
          isBot={seat.isBot}
          isTurn={turnSeat === pos.seat}
          handCount={seat.handCount}
          downCount={seat.downCount}
          upcards={seat.upcards}
          awaySecondsLeft={seat.awaySecondsLeft}
          awayGraceSeconds={seat.awayGraceSeconds}
          pointer={pos.pointer}
          compact={bp === 'phone'}
        />
      </div>
    );
  };

  return (
    <section
      ref={rootRef}
      className={[styles.scene, styles[bp], className ?? ''].filter(Boolean).join(' ')}
      aria-label="The table"
      data-breakpoint={bp}
      data-players={seats.length}
    >
      <div className={styles.band}>
        <Hearth measure={measureHearth} className={styles.hearth} />
        <p className={styles.fireCount}>{`${burnedCount} in the fire`}</p>
      </div>

      <div className={styles.table}>
        {bp === 'phone' ? (
          <div className={styles.row}>
            {[...opponents].sort((a, b) => (a.rowIndex ?? 0) - (b.rowIndex ?? 0)).map(plaque)}
          </div>
        ) : (
          opponents.map(plaque)
        )}

        <div className={styles.centre}>
          <Stock count={stockCount} />
          <Wastepile pile={pile} />
          <PileStatus requirement={requirement} className={styles.status} />
        </div>

        <div className={styles.viewer} data-slot="bottom" data-seat-anchor={viewerSeat}>
          {viewer}
        </div>
      </div>

      <div
        ref={layerRef}
        className={styles.motionLayer}
        data-motion-layer=""
        aria-hidden="true"
        inert
      />
    </section>
  );
}
