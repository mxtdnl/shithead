import { useNavigate } from 'react-router';
import styles from './Home.module.css';

export function Home() {
  const navigate = useNavigate();

  return (
    <main className={styles.page}>
      <header className={styles.sign}>
        <div className={styles.bracket} aria-hidden="true" />
        <div className={styles.board}>
          <h1 className={styles.wordmark}>Shithead</h1>
        </div>
      </header>

      <p className={styles.tagline}>The card game, played by the fire.</p>

      {/* Placeholder actions: Start and Join are wired up in Session 8. */}
      <nav className={styles.actions} aria-label="Main menu">
        <button type="button" className={`${styles.button} ${styles.primary}`}>
          Start a table
        </button>
        <button type="button" className={`${styles.button} ${styles.secondary}`}>
          Join a table
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          onClick={() => navigate('/practice')}
        >
          Practice
        </button>
      </nav>
    </main>
  );
}
