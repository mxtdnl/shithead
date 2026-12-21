import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useDocumentTitle } from '../meta/useDocumentTitle';
import styles from './PlaceholderScreen.module.css';

interface PlaceholderScreenProps {
  title: string;
  /** The page title, when it differs from the heading. */
  pageTitle?: string;
  children: ReactNode;
}

/** A plain screen: a carved wood panel with a heading, a message and the way home. */
export function PlaceholderScreen({ title, pageTitle, children }: PlaceholderScreenProps) {
  useDocumentTitle(pageTitle ?? title);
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
