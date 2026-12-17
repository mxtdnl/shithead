import type { CSSProperties } from 'react';
import { cardName, type Card as CardCode } from '../../engine';
import { BeerMat } from '../BeerMat/BeerMat';
import { Card } from '../cards';
import { pileScatter } from './pileScatter';
import styles from './TableScene.module.css';

export interface WastepileProps {
  pile: readonly CardCode[];
}

/** Cards of the pile drawn on the mat (DESIGN_STYLE.md §8.5). */
export const PILE_VISIBLE = 4;

/** The wastepile on its beer mat: the top four cards, thrown rather than stacked. */
export function Wastepile({ pile }: WastepileProps) {
  const visible = pile.slice(-PILE_VISIBLE);
  const top = pile[pile.length - 1];
  const label =
    pile.length === 0
      ? 'Wastepile, empty'
      : `Wastepile, ${pile.length} ${pile.length === 1 ? 'card' : 'cards'}, ${cardName(top as CardCode)} on top`;
  return (
    <div className={styles.pile} role="group" aria-label={label}>
      <BeerMat className={styles.mat} />
      <div className={styles.pileCards} data-zone="pile" data-motion-anchor="pile">
        {visible.map((card) => {
          const s = pileScatter(card);
          const style = {
            '--scatter-r': s.rotate,
            '--scatter-x': s.x,
            '--scatter-y': s.y,
          } as CSSProperties;
          const three = card.startsWith('3');
          return (
            <Card
              key={card}
              card={card}
              size="pile"
              className={[styles.pileCard, three ? styles.three : ''].filter(Boolean).join(' ')}
              style={style}
            />
          );
        })}
      </div>
    </div>
  );
}
