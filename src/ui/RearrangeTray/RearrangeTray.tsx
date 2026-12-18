import { Check } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import type { Card as CardCode } from '../../engine';
import { Button } from '../Button/Button';
import { Card } from '../cards';
import styles from './RearrangeTray.module.css';

export interface ReadyEntry {
  name: string;
  ready: boolean;
}

export interface RearrangeTrayProps {
  hand: readonly CardCode[];
  up: readonly CardCode[];
  /** The viewer's downcards, by slot: shown face down under the upcards. */
  down: readonly (CardCode | null)[];
  /** The viewer's seat index, for the face-down cards' motion keys. */
  seat: number;
  /** False once the viewer is ready. */
  canSwap: boolean;
  viewerReady: boolean;
  onSwap: (handCard: CardCode, upCard: CardCode) => void;
  onReady: () => void;
  /** Everyone at the table, in turn order. */
  readyList: readonly ReadyEntry[];
  /** Phone: hand cards at table size, hand and upcards side by side. */
  compact?: boolean;
  className?: string;
}

type Zone = 'hand' | 'up';
const DRAG_TYPE = 'application/x-shithead-card';

function finePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: fine)').matches
    : false;
}

/**
 * Before play: swap hand cards with upcards (tap one then the other, or drag
 * on pointer devices), then press Ready (DESIGN_STYLE.md §9).
 */
export function RearrangeTray({
  hand,
  up,
  down,
  seat,
  canSwap,
  viewerReady,
  onSwap,
  onReady,
  readyList,
  compact = false,
  className,
}: RearrangeTrayProps) {
  const [picked, setPicked] = useState<{ zone: Zone; card: CardCode } | null>(null);
  const draggable = canSwap && finePointer();
  // Forget a pick whose card has moved.
  const current =
    picked && (picked.zone === 'hand' ? hand : up).includes(picked.card) ? picked : null;

  const swap = (a: { zone: Zone; card: CardCode }, b: { zone: Zone; card: CardCode }) => {
    setPicked(null);
    if (a.zone === b.zone) return;
    const handCard = a.zone === 'hand' ? a.card : b.card;
    const upCard = a.zone === 'up' ? a.card : b.card;
    onSwap(handCard, upCard);
  };

  const tap = (zone: Zone, card: CardCode) => {
    if (!canSwap) return;
    if (!current || current.zone === zone) {
      setPicked(current?.card === card ? null : { zone, card });
      return;
    }
    swap(current, { zone, card });
  };

  const dragProps = (zone: Zone, card: CardCode) =>
    draggable
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(DRAG_TYPE, `${zone}:${card}`);
            e.dataTransfer.effectAllowed = 'move';
          },
          onDragOver: (e: DragEvent) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
          },
          onDrop: (e: DragEvent) => {
            const [fromZone, fromCard] = e.dataTransfer.getData(DRAG_TYPE).split(':');
            if (!fromZone || !fromCard) return;
            e.preventDefault();
            swap({ zone: fromZone as Zone, card: fromCard as CardCode }, { zone, card });
          },
        }
      : {};

  const cardFor = (zone: Zone, card: CardCode, size: 'hand' | 'table') => (
    <span key={card} className={styles.slot} data-drag-zone={zone} {...dragProps(zone, card)}>
      <Card
        card={card}
        size={size}
        state={current?.card === card ? 'selected' : 'resting'}
        onActivate={canSwap ? () => tap(zone, card) : undefined}
      />
    </span>
  );

  const waitingFor = readyList.filter((p) => !p.ready).map((p) => p.name);

  return (
    <section
      className={[styles.tray, compact ? styles.compact : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      aria-label="Set out your table cards"
    >
      <p className={styles.hint}>
        {canSwap
          ? 'Tap a hand card, then an upcard, to swap them.'
          : `Waiting for ${waitingFor.join(', ') || 'the others'}…`}
      </p>
      <div className={styles.groups}>
        <div className={styles.group}>
          <h3 className={styles.label}>Hand</h3>
          <div className={styles.cards} data-zone="hand" role="group" aria-label="Your hand">
            {hand.map((card) => cardFor('hand', card, compact ? 'table' : 'hand'))}
          </div>
        </div>
        <div className={styles.group}>
          <h3 className={styles.label}>Upcards</h3>
          <div className={styles.cards} role="group" aria-label="Your upcards">
            {[0, 1, 2].map((k) => {
              const upCard = up[k];
              return (
                <div key={k} className={styles.stack}>
                  {down[k] && (
                    <span data-zone="down" className={styles.under}>
                      <Card
                        faceDown
                        size="table"
                        motionKey={`down:${seat}:${k}`}
                        label={`Face-down card ${k + 1} of 3`}
                      />
                    </span>
                  )}
                  {upCard && (
                    <span data-zone="up" className={styles.over}>
                      {cardFor('up', upCard, 'table')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className={styles.footer}>
        <Button onClick={onReady} disabled={viewerReady}>
          {viewerReady ? 'Ready — waiting' : 'Ready'}
        </Button>
        <ul className={styles.readyList} aria-label="Who's ready">
          {readyList.map((p, i) => (
            <li key={i} className={p.ready ? styles.isReady : styles.notReady}>
              {p.ready && <Check aria-hidden="true" size={16} strokeWidth={1.75} />}
              <span>{p.name}</span>
              <span className="visually-hidden">{p.ready ? ', ready' : ', choosing'}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
