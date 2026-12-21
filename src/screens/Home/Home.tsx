import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { normaliseCode } from '../../net/types';
import { storedName } from '../../state';
import { Button, MatSign, SoundToggle, TextInput, useDocumentTitle } from '../../ui';
import styles from './Home.module.css';

/** Where to go next, via the Name screen if no name is stored yet. */
export function withName(path: string, name: string): string {
  return name ? path : `/name?next=${encodeURIComponent(path)}`;
}

export function Home() {
  useDocumentTitle();
  const navigate = useNavigate();
  const [name] = useState(storedName);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();

  const join = (e: FormEvent) => {
    e.preventDefault();
    const normalised = normaliseCode(code);
    if (!normalised) {
      setError('Room codes are four letters, like KTRB.');
      return;
    }
    navigate(withName(`/room/${normalised}`, name));
  };

  return (
    <main className={styles.page}>
      <SoundToggle className={styles.sound} />
      <MatSign className={styles.mat} />

      <nav className={styles.actions} aria-label="Main menu">
        <Button variant="ember" fullWidth onClick={() => navigate(withName('/new', name))}>
          Start a table
        </Button>
        <div className={styles.pair}>
          <Button
            variant="paper"
            fullWidth
            aria-expanded={joining}
            aria-controls="join-form"
            onClick={() => setJoining((open) => !open)}
          >
            Join a table
          </Button>
          <Button variant="paper" fullWidth onClick={() => navigate('/practice')}>
            Practice
          </Button>
        </div>
        {joining && (
          <form id="join-form" className={styles.join} onSubmit={join} noValidate>
            <TextInput
              label="Room code"
              name="code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={4}
              value={code}
              error={error}
              className={styles.codeField}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- opened by the user to type into
              autoFocus
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError(undefined);
              }}
            />
            <Button type="submit" variant="ember">
              Join
            </Button>
          </form>
        )}
        <Link className={`${styles.chip} ${styles.rules}`} to="/rules">
          House rules
        </Link>
      </nav>

      {name && (
        <p className={`${styles.chip} ${styles.name}`}>
          <span>
            Drinking as <strong>{name}</strong>
          </span>
          <Link className={styles.change} to="/name?next=%2F">
            Change name
          </Link>
        </p>
      )}
    </main>
  );
}
