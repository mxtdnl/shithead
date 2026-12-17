import { useNavigate } from 'react-router';
import { Button, PubSign } from '../../ui';
import styles from './Home.module.css';

export function Home() {
  const navigate = useNavigate();

  return (
    <main className={styles.page}>
      <header className={styles.sign}>
        <PubSign />
      </header>

      <p className={styles.tagline}>The card game, played by the fire.</p>

      {/* Placeholder actions: Start and Join are wired up in Session 8. */}
      <nav className={styles.actions} aria-label="Main menu">
        <Button fullWidth>Start a table</Button>
        <Button variant="secondary" fullWidth>
          Join a table
        </Button>
        <Button variant="secondary" fullWidth onClick={() => navigate('/practice')}>
          Practice
        </Button>
      </nav>
    </main>
  );
}
