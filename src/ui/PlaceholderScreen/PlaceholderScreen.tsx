import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './PlaceholderScreen.module.css';

interface PlaceholderScreenProps {
  title: string;
  children: ReactNode;
}

/** Temporary screen shell for routes that later sessions will build. */
export function PlaceholderScreen({ title, children }: PlaceholderScreenProps) {
  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <h1>{title}</h1>
        <div className={styles.body}>{children}</div>
        <Link className={styles.back} to="/">
          Back to the bar
        </Link>
      </div>
    </main>
  );
}
