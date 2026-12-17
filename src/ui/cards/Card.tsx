import type { CSSProperties, KeyboardEventHandler } from 'react';
import { cardName, type Card as CardCode } from '../../engine';
import { CardBack } from './CardBack';
import { CardFace, type CardSize } from './CardFace';
import styles from './Card.module.css';

/** Visual state of a card (DESIGN_STYLE.md §8.4). "hover" forces the hover look, for the styleguide. */
export type CardState = 'resting' | 'hover' | 'playable' | 'unplayable' | 'selected';

export interface CardProps {
  /** The card; leave out for an unknown face-down card. */
  card?: CardCode;
  size: CardSize;
  state?: CardState;
  faceDown?: boolean;
  /** Makes the card a button. Not called while the card is unplayable. */
  onActivate?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
  /** Overrides the card's name, e.g. "Face-down card 2 of 3". The state is still appended. */
  label?: string;
  tabIndex?: number;
  /**
   * Identity for the motion layer (src/ui/motion). Defaults to the card code
   * when the face is shown; give face-down cards one such as "down:0:1".
   */
  motionKey?: string;
  className?: string;
  style?: CSSProperties;
}

const STATE_SUFFIX: Record<CardState, string> = {
  resting: '',
  hover: '',
  playable: ', playable',
  unplayable: ', not playable',
  selected: ', selected',
};

/** Accessible name: "Nine of hearts, playable" (DESIGN_STYLE.md §14). */
export function cardLabel(
  card: CardCode | undefined,
  state: CardState,
  faceDown: boolean,
  label?: string,
) {
  const name = label ?? (faceDown || !card ? 'Face-down card' : cardName(card));
  return `${name}${STATE_SUFFIX[state]}`;
}

/** One playing card: face or back, sized from tokens, a button when interactive. */
export function Card({
  card,
  size,
  state = 'resting',
  faceDown = false,
  onActivate,
  onKeyDown,
  label,
  tabIndex,
  motionKey,
  className,
  style,
}: CardProps) {
  const showBack = faceDown || !card;
  const interactive = onActivate !== undefined;
  const classes = [
    styles.card,
    styles[size],
    state !== 'resting' ? styles[state] : '',
    interactive ? styles.interactive : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const name = cardLabel(card, state, showBack, label);
  const art = showBack ? <CardBack /> : <CardFace card={card} />;
  const key = motionKey ?? (showBack ? undefined : card);

  if (!interactive) {
    return (
      <span
        role="img"
        aria-label={name}
        className={classes}
        style={style}
        data-state={state}
        data-motion-key={key}
      >
        {art}
      </span>
    );
  }

  const unplayable = state === 'unplayable';
  return (
    <button
      type="button"
      className={classes}
      style={style}
      aria-label={name}
      aria-disabled={unplayable || undefined}
      data-state={state}
      data-motion-key={key}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onClick={() => {
        if (!unplayable) onActivate();
      }}
    >
      {art}
    </button>
  );
}
