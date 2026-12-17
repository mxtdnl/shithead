import type { CSSProperties } from 'react';
import { Card } from '../cards';
import styles from './TableScene.module.css';

export interface StockProps {
  count: number;
}

/** Layers drawn under the top card: depth grows with the cards left (DESIGN_STYLE.md §8.5). */
export function stockLayers(count: number): number {
  return count <= 0 ? 0 : Math.min(6, Math.ceil(count / 8));
}

/** The squared stock deck with a count, or "Last orders — stock's dry". */
export function Stock({ count }: StockProps) {
  const layers = stockLayers(count);
  return (
    <div className={styles.stock} data-motion-anchor="stock">
      {count > 0 ? (
        <>
          <div
            className={styles.deck}
            role="img"
            aria-label={`Stock, ${count} ${count === 1 ? 'card' : 'cards'} left`}
            style={{ '--stock-layers': layers - 1 } as CSSProperties}
          >
            {Array.from({ length: layers - 1 }, (_, i) => (
              <span
                key={i}
                className={styles.deckLayer}
                style={{ '--layer': layers - 1 - i } as CSSProperties}
                aria-hidden="true"
              />
            ))}
            <span className={styles.deckTop} data-stock-top="">
              <Card faceDown size="pile" />
            </span>
          </div>
          <p className={styles.stockCount} aria-hidden="true">
            {`${count} in the stock`}
          </p>
        </>
      ) : (
        <p className={styles.stockEmpty}>Last orders — stock's dry</p>
      )}
    </div>
  );
}
