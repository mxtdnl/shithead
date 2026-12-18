import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { Card as CardCode } from '../../engine';
import { Card, type CardSize, type CardState } from '../../ui';
import { keyAction, nextIndex } from './keyboard';
import styles from './Table.module.css';

export interface RowCard {
  card?: CardCode;
  faceDown?: boolean;
  label?: string;
  motionKey?: string;
  state?: CardState;
  /** Makes the card a button in the row's roving focus. */
  onActivate?: () => void;
}

export interface RowSlot {
  key: string;
  /** The card on top (the one that can be a button). */
  main?: RowCard;
  /** A face-down card underneath (upcards over downcards). */
  under?: RowCard;
}

export interface CardRowProps {
  label: string;
  zone: 'hand' | 'table';
  size: CardSize;
  slots: readonly RowSlot[];
  /** Space on a card. */
  onToggle?: (slot: RowSlot) => void;
  /** Enter on a card. */
  onPlay?: (slot: RowSlot) => void;
  className?: string;
  style?: CSSProperties;
}

function zoneOf(card: RowCard): 'down' | 'up' {
  return card.faceDown ? 'down' : 'up';
}

/**
 * A row of the viewer's cards with roving focus: Tab enters at one card,
 * ←/→/Home/End move between cards, Space toggles, Enter plays
 * (DESIGN_STYLE.md §14). If the focused card leaves the row (played,
 * or the viewer changes), focus moves to the nearest card that is left.
 */
export function CardRow({
  label,
  zone,
  size,
  slots,
  onToggle,
  onPlay,
  className,
  style,
}: CardRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const hadFocus = useRef(false);
  const interactive = slots.filter((s) => s.main?.onActivate);
  const activeIndex = Math.min(active, Math.max(0, interactive.length - 1));

  const buttons = () =>
    Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !hadFocus.current) return;
    if (el.contains(document.activeElement)) return;
    const list = buttons();
    if (list.length === 0) {
      hadFocus.current = false;
      return;
    }
    // Only take focus back if it fell to nowhere (the focused card was removed).
    if (document.activeElement === document.body || document.activeElement === null) {
      list[Math.min(activeIndex, list.length - 1)]?.focus();
    } else {
      hadFocus.current = false;
    }
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const action = keyAction(e);
    if (!action || action.type === 'pickup' || action.type === 'readPile') return;
    const list = buttons();
    const index = list.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    e.stopPropagation();
    const slot = interactive[index];
    if (action.type === 'toggle') {
      if (slot) onToggle?.(slot);
      return;
    }
    if (action.type === 'play') {
      if (slot) onPlay?.(slot);
      return;
    }
    const next = nextIndex(action, index, list.length);
    setActive(next);
    list[next]?.focus();
  };

  let i = -1;
  const render = (card: RowCard, inStack: boolean): ReactNode => {
    const isButton = card.onActivate !== undefined;
    if (isButton) i++;
    const index = i;
    const element = (
      <Card
        card={card.card}
        faceDown={card.faceDown}
        label={card.label}
        motionKey={card.motionKey}
        size={size}
        state={card.state ?? 'resting'}
        onActivate={card.onActivate}
        tabIndex={isButton ? (index === activeIndex ? 0 : -1) : undefined}
        className={zone === 'hand' ? styles.handCard : undefined}
      />
    );
    return inStack ? (
      <span data-zone={zoneOf(card)} className={card.faceDown ? styles.under : styles.over}>
        {element}
      </span>
    ) : (
      element
    );
  };

  return (
    // A labelled group of card buttons; keys are delegated here for roving focus.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={[zone === 'hand' ? styles.hand : styles.tableCards, className ?? '']
        .filter(Boolean)
        .join(' ')}
      data-zone={zone === 'hand' ? 'hand' : undefined}
      style={style}
      onKeyDown={onKeyDown}
      onFocus={(e) => {
        hadFocus.current = true;
        const index = buttons().indexOf(e.target as unknown as HTMLButtonElement);
        if (index >= 0 && index !== activeIndex) setActive(index);
      }}
      onBlur={(e) => {
        if (!ref.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) {
          hadFocus.current = false;
        }
      }}
    >
      {slots.map((slot) =>
        zone === 'hand' ? (
          <Fragment key={slot.key}>{slot.main && render(slot.main, false)}</Fragment>
        ) : (
          <div key={slot.key} className={styles.stack}>
            {slot.under && render(slot.under, true)}
            {slot.main && render(slot.main, true)}
          </div>
        ),
      )}
    </div>
  );
}
