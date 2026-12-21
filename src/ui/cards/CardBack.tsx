import { useId, type CSSProperties } from 'react';
import { HearthFlameIcon } from '../icons';
import styles from './CardBack.module.css';
import type { CardSize } from './CardFace';
import { CARD_H, CARD_RADIUS, CARD_W } from './geometry';

export interface CardBackProps {
  size?: CardSize;
  className?: string;
  style?: CSSProperties;
}

/** Inner border: 4% of the card width (DESIGN_STYLE.md §8.2). */
const INSET = CARD_W * 0.04;

/**
 * Racing-green back with a brass diamond lattice and a hearth-flame medallion
 * (DESIGN_STYLE.md §8.2). Used for the stock, downcards and hidden hands.
 */
export function CardBack({ size, className, style }: CardBackProps) {
  // useId may contain characters that are awkward inside url(#…).
  const patternId = `lattice-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const classes = [styles.back, size ? styles[size] : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  const inner = { x: INSET, y: INSET, w: CARD_W - 2 * INSET, h: CARD_H - 2 * INSET };

  return (
    <svg
      className={classes}
      style={style}
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={patternId}
          width={23}
          height={23}
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(${CARD_W / 2} ${CARD_H / 2}) rotate(45)`}
        >
          <path className={styles.lattice} d="M0 0H23M0 0V23" strokeWidth={2} fill="none" />
        </pattern>
      </defs>
      <rect
        className={styles.border}
        x={0.5}
        y={0.5}
        width={CARD_W - 1}
        height={CARD_H - 1}
        rx={CARD_RADIUS}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        className={styles.field}
        x={inner.x}
        y={inner.y}
        width={inner.w}
        height={inner.h}
        rx={CARD_RADIUS - INSET / 2}
      />
      <rect
        x={inner.x}
        y={inner.y}
        width={inner.w}
        height={inner.h}
        rx={CARD_RADIUS - INSET / 2}
        fill={`url(#${patternId})`}
      />
      <ellipse
        className={styles.medallion}
        cx={CARD_W / 2}
        cy={CARD_H / 2}
        rx={56}
        ry={76}
        strokeWidth={4}
      />
      <ellipse
        className={styles.medallion}
        cx={CARD_W / 2}
        cy={CARD_H / 2}
        rx={47}
        ry={67}
        strokeWidth={1.25}
      />
      <g className={styles.flame}>
        <HearthFlameIcon
          x={CARD_W / 2 - 34}
          y={CARD_H / 2 - 36}
          width={68}
          height={68}
          strokeWidth={1.6}
        />
      </g>
    </svg>
  );
}
