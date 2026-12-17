import type { ComponentType } from 'react';
import { rankOf, suitOf, type Card, type Rank, type Suit } from '../../engine';
import {
  CrownIcon,
  PowerBurnIcon,
  PowerInvisibleIcon,
  PowerResetIcon,
  PowerSevenIcon,
  RoseIcon,
  TankardIcon,
  type IconProps,
} from '../icons';
import styles from './CardFace.module.css';
import { CARD_H, CARD_RADIUS, CARD_W, RANK_LABELS, pipLayout, pipSize } from './geometry';
import { GLYPHS, GLYPH_UNITS_PER_EM } from './glyphs';
import { SuitIcon, isRedSuit } from './suits';

interface GlyphTextProps {
  text: string;
  /** Horizontal centre. */
  x: number;
  baseline: number;
  /** Em size in card units. */
  size: number;
  /** Squeezes wide labels ("10") to fit the index column. */
  maxWidth?: number;
}

/** Rank lettering as Fraunces outlines (see scripts/generate-card-glyphs.mjs). */
function GlyphText({ text, x, baseline, size, maxWidth }: GlyphTextProps) {
  const chars = Array.from(text)
    .map((ch) => GLYPHS[ch])
    .filter((g) => g !== undefined);
  const first = chars[0];
  const last = chars[chars.length - 1];
  if (!first || !last) return null;
  const scale = size / GLYPH_UNITS_PER_EM;
  // Ink extent: from the first glyph's left edge to the last glyph's right edge.
  const totalAdvance = chars.slice(0, -1).reduce((sum, g) => sum + g.advance, 0);
  const inkWidth = (totalAdvance + last.maxX - first.minX) * scale;
  const squeeze = maxWidth && inkWidth > maxWidth ? maxWidth / inkWidth : 1;
  let pen = x - (inkWidth * squeeze) / 2 - first.minX * scale * squeeze;
  return (
    <g className={styles.index}>
      {chars.map((glyph, i) => {
        const at = pen;
        pen += glyph.advance * scale * squeeze;
        return (
          <path
            key={i}
            d={glyph.d}
            transform={`translate(${at} ${baseline}) scale(${scale * squeeze} ${scale})`}
          />
        );
      })}
    </g>
  );
}

export type CardSize = 'hand' | 'pile' | 'table' | 'opponent';

const POWER_MARKS: Partial<Record<Rank, ComponentType<IconProps>>> = {
  '2': PowerResetIcon,
  '3': PowerInvisibleIcon,
  '7': PowerSevenIcon,
  T: PowerBurnIcon,
};

const EMBLEMS: Partial<Record<Rank, ComponentType<IconProps>>> = {
  J: TankardIcon,
  Q: RoseIcon,
  K: CrownIcon,
};

/** Corner index: rank over suit. Drawn top-left; the caller rotates a copy for bottom-right. */
function CornerIndex({ rank, suit }: { rank: Rank; suit: Suit }) {
  const label = RANK_LABELS[rank];
  return (
    <g>
      <GlyphText text={label} x={27} baseline={56} size={50} maxWidth={44} />
      <SuitIcon suit={suit} x={13} y={64} width={28} height={28} />
    </g>
  );
}

function Pips({ rank, suit }: { rank: Rank; suit: Suit }) {
  const size = pipSize(rank);
  return (
    <g>
      {pipLayout(rank).map(({ x, y, flipped }) => (
        <SuitIcon
          key={`${x}-${y}`}
          suit={suit}
          x={x - size / 2}
          y={y - size / 2}
          width={size}
          height={size}
          transform={flipped ? `rotate(180 ${x} ${y})` : undefined}
        />
      ))}
    </g>
  );
}

function Ace({ suit }: { suit: Suit }) {
  const size = suit === 'S' ? 104 : 120;
  return (
    <g>
      {suit === 'S' && (
        <g className={styles.flourish} fill="none" stroke="currentColor">
          <circle cx={125} cy={175} r={80} strokeWidth={5} />
          <circle cx={125} cy={175} r={71} strokeWidth={1.5} />
          {[0, 90, 180, 270].map((angle) => (
            <path
              key={angle}
              d="M125 87l7 8-7 8-7-8z"
              fill="currentColor"
              stroke="none"
              transform={`rotate(${angle} 125 175)`}
            />
          ))}
        </g>
      )}
      <SuitIcon suit={suit} x={125 - size / 2} y={175 - size / 2} width={size} height={size} />
    </g>
  );
}

/** A brass curl tucked into one corner of the court frame; rotated for the others. */
const FLOURISH = 'M0 30C0 12 12 0 30 0M8 30c0-12 10-22 22-22M14 14l5 5';

function Court({ rank, suit }: { rank: Rank; suit: Suit }) {
  const Emblem = EMBLEMS[rank];
  const frame = { x: 52, y: 42, w: 146, h: 266 };
  const corners: Array<[number, number, number]> = [
    [frame.x + 7, frame.y + 7, 0],
    [frame.x + frame.w - 7, frame.y + 7, 90],
    [frame.x + frame.w - 7, frame.y + frame.h - 7, 180],
    [frame.x + 7, frame.y + frame.h - 7, 270],
  ];
  return (
    <g>
      <rect
        className={styles.courtFrame}
        x={frame.x}
        y={frame.y}
        width={frame.w}
        height={frame.h}
        rx={6}
        strokeWidth={3}
      />
      <rect
        className={styles.courtFrame}
        x={frame.x + 7}
        y={frame.y + 7}
        width={frame.w - 14}
        height={frame.h - 14}
        rx={3}
        strokeWidth={1.5}
      />
      <g
        className={styles.flourish}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
      >
        {corners.map(([x, y, angle]) => (
          <path key={angle} d={FLOURISH} transform={`translate(${x} ${y}) rotate(${angle})`} />
        ))}
      </g>
      {Emblem && <Emblem x={93} y={70} width={64} height={64} />}
      <GlyphText text={RANK_LABELS[rank]} x={125} baseline={236} size={110} />
      <SuitIcon suit={suit} x={108} y={250} width={34} height={34} />
    </g>
  );
}

export interface CardFaceProps {
  card: Card;
  /** Sets the width from the --card-w-* tokens; omit to fill the parent. */
  size?: CardSize;
  className?: string;
}

/** The face of one card, drawn entirely in SVG (DESIGN_STYLE.md §8.1). Decorative: label it from outside. */
export function CardFace({ card, size, className }: CardFaceProps) {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const Power = POWER_MARKS[rank];
  const isCourt = rank === 'J' || rank === 'Q' || rank === 'K';
  const classes = [
    styles.face,
    isRedSuit(suit) ? styles.red : styles.black,
    size ? styles[size] : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      className={classes}
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      aria-hidden="true"
      focusable="false"
      data-card={card}
    >
      <rect
        className={styles.paper}
        x={0.5}
        y={0.5}
        width={CARD_W - 1}
        height={CARD_H - 1}
        rx={CARD_RADIUS}
        vectorEffect="non-scaling-stroke"
      />
      <CornerIndex rank={rank} suit={suit} />
      <g transform={`rotate(180 ${CARD_W / 2} ${CARD_H / 2})`}>
        <CornerIndex rank={rank} suit={suit} />
      </g>
      {Power && (
        <g className={styles.power}>
          <Power x={17} y={98} width={20} height={20} strokeWidth={2.75} />
        </g>
      )}
      {rank === 'A' ? (
        <Ace suit={suit} />
      ) : isCourt ? (
        <Court rank={rank} suit={suit} />
      ) : (
        <Pips rank={rank} suit={suit} />
      )}
    </svg>
  );
}
