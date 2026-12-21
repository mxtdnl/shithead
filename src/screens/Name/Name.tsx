import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { cleanName, MAX_NAME, storedName, storeName } from '../../state';
import { Button, TextInput, useDocumentTitle } from '../../ui';
import styles from './Name.module.css';

/** Only same-site paths are followed after naming yourself. */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

/** /name?next=… — asked before starting or joining a table; also reached from Home to change it. */
export function Name() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [initial] = useState(storedName);
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  useDocumentTitle('Your name');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanName(name);
    if (!clean) {
      setError('The landlord needs a name for the slate.');
      return;
    }
    storeName(clean);
    navigate(next, { replace: true });
  };

  return (
    <main className={styles.page}>
      <form className={styles.panel} onSubmit={submit} noValidate>
        <h1 className={styles.title}>{initial ? 'Change your name' : 'Who’s drinking?'}</h1>
        <p className={styles.intro}>The name the others see at the table.</p>
        <TextInput
          label="Your name"
          hint={`Up to ${MAX_NAME} characters`}
          name="name"
          autoComplete="nickname"
          maxLength={MAX_NAME}
          value={name}
          error={error}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the only field on a screen opened to fill it
          autoFocus
          onChange={(e) => {
            setName(e.target.value);
            setError(undefined);
          }}
        />
        <Button type="submit" fullWidth>
          That’s me
        </Button>
        <Link className={styles.back} to="/">
          Back to the bar
        </Link>
      </form>
    </main>
  );
}
