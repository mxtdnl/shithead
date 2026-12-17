import type { HTMLAttributes, ReactNode } from 'react';
import styles from './PubSign.module.css';

export interface HangingSignProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  boardClassName?: string;
}

/** A board hung from a brass bracket on two chains. */
export function HangingSign({ children, className, boardClassName, ...rest }: HangingSignProps) {
  return (
    <div {...rest} className={[styles.sign, className ?? ''].filter(Boolean).join(' ')}>
      <div className={styles.bracket} aria-hidden="true" />
      <div className={[styles.board, boardClassName ?? ''].filter(Boolean).join(' ')}>
        {children}
      </div>
    </div>
  );
}
