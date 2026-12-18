import type { CSSProperties, KeyboardEvent } from 'react';
import { rankValue, rankOf, type Card as CardCode } from '../../engine';
import { isLegalSelection, playableCards, selectionSummary, type GameView } from '../../state';
import { ActionBar, type CardState } from '../../ui';
import { CardRow, type RowSlot } from './CardRow';
import { keyAction } from './keyboard';
import styles from './Table.module.css';

export interface PlayAreaProps {
  view: GameView;
  selection: readonly CardCode[];
  /** "Your round", "Sam's round". */
  roundLine: string | null;
  onToggle: (card: CardCode, sourceCards: readonly CardCode[]) => void;
  onPlay: (cards: readonly CardCode[]) => void;
  onPlayDown: (slot: 0 | 1 | 2) => void;
  onPickUp: () => void;
  onReadPile: () => void;
}

/** Beyond this many cards a phone hand scrolls; shorter hands never clip cards in flight. */
const LONG_HAND = 8;

/** Hand cards in rank order, then suit. */
export function sortHand(cards: readonly CardCode[]): CardCode[] {
  return [...cards].sort(
    (a, b) => rankValue(rankOf(a)) - rankValue(rankOf(b)) || a.localeCompare(b),
  );
}

/**
 * The viewer's side of the table in the play phase: upcards over downcards,
 * the hand fan and the action bar. Focus order follows DESIGN_STYLE.md §14:
 * hand → action bar → upcards → downcards; CSS puts the table cards on top.
 */
export function PlayArea({
  view,
  selection,
  roundLine,
  onToggle,
  onPlay,
  onPlayDown,
  onPickUp,
  onReadPile,
}: PlayAreaProps) {
  const { state, viewerSeat, legalMoves, source, isViewerTurn } = view;
  const me = state.players[viewerSeat];
  const seatIndex = state.order.indexOf(viewerSeat);
  const playing = state.phase === 'play';
  const playable = playableCards(legalMoves);
  const canPlay = isLegalSelection(selection, legalMoves);
  const canPickUp = legalMoves.some((m) => m.type === 'pickup');

  const stateOf = (card: CardCode, from: 'hand' | 'up'): CardState => {
    if (!isViewerTurn || source !== from) return 'resting';
    if (selection.includes(card)) return 'selected';
    return playable.has(card) ? 'playable' : 'unplayable';
  };

  const hand = sortHand(me.hand);
  const up = me.up;

  /** Enter: play the selection; with nothing selected, the focused card alone. */
  const playFrom = (card: CardCode | undefined) => {
    if (selection.length > 0) {
      if (canPlay) onPlay(selection);
      return;
    }
    if (card && isLegalSelection([card], legalMoves)) onPlay([card]);
  };

  const handSlots: RowSlot[] = hand.map((card) => ({
    key: card,
    main: {
      card,
      state: stateOf(card, 'hand'),
      // Always buttons while playing, so the keyboard can move through the hand.
      onActivate: playing
        ? () => {
            if (isViewerTurn && source === 'hand') onToggle(card, hand);
          }
        : undefined,
    },
  }));

  const tableSlots: RowSlot[] = [0, 1, 2].map((k) => {
    const down = me.down[k];
    const upCard = up[k];
    const downCard = {
      faceDown: true,
      motionKey: `down:${seatIndex}:${k}`,
      label: `Face-down card ${k + 1} of 3`,
    };
    if (source === 'down' && isViewerTurn && down) {
      return {
        key: `slot${k}`,
        main: { ...downCard, onActivate: () => onPlayDown(k as 0 | 1 | 2) },
      };
    }
    return {
      key: `slot${k}`,
      under: down ? downCard : undefined,
      main: upCard
        ? {
            card: upCard,
            state: stateOf(upCard, 'up'),
            onActivate: isViewerTurn && source === 'up' ? () => onToggle(upCard, up) : undefined,
          }
        : undefined,
    };
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"]')) return;
    const action = keyAction(e);
    if (action?.type === 'pickup') {
      e.preventDefault();
      if (canPickUp) onPickUp();
    } else if (action?.type === 'readPile') {
      e.preventDefault();
      onReadPile();
    }
  };

  const summary = selectionSummary(selection);
  const tableLabel =
    source === 'down' && isViewerTurn
      ? 'Your downcards: choose one to turn over'
      : source === 'up' && isViewerTurn
        ? 'Your upcards'
        : 'Your table cards';

  return (
    // Key handling for P and R bubbles up from the cards and buttons inside.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.playArea} onKeyDown={onKeyDown} data-source={source}>
      {roundLine && (
        <p className={[styles.roundLine, isViewerTurn ? styles.myRound : ''].join(' ')}>
          {roundLine}
        </p>
      )}
      <CardRow
        label="Your hand"
        zone="hand"
        size="hand"
        slots={handSlots}
        onToggle={(slot) => slot.main?.onActivate?.()}
        onPlay={(slot) => playFrom(slot.main?.card)}
        className={hand.length > LONG_HAND ? styles.longHand : undefined}
        style={{ '--hand-count': hand.length } as CSSProperties}
      />
      {playing && (
        <ActionBar
          className={styles.actionBar}
          selection={summary}
          canPlay={canPlay}
          canPickUp={canPickUp}
          onPlay={() => onPlay(selection)}
          onPickUp={onPickUp}
        />
      )}
      <CardRow
        label={tableLabel}
        zone="table"
        size="table"
        slots={tableSlots}
        onToggle={(slot) => slot.main?.onActivate?.()}
        onPlay={(slot) =>
          slot.main?.faceDown ? slot.main.onActivate?.() : playFrom(slot.main?.card)
        }
      />
    </div>
  );
}
