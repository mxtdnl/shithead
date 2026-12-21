import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { connect, createRoom } from '../../net';
import { firebaseConfigured } from '../../net/config';
import { NotConfigured } from './NotConfigured';
import { storedName } from '../../state';
import { Button, PlaceholderScreen } from '../../ui';

/** /new — sets up a table with you as host, then goes to its lobby. Lazy-loaded (Firebase). */
export function NewTable() {
  const navigate = useNavigate();
  const [name] = useState(storedName);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);

  const configured = firebaseConfigured();

  useEffect(() => {
    if (!configured || !name || started.current === attempt) return;
    started.current = attempt;
    connect(name)
      .then((ctx) => createRoom(ctx))
      .then((code) => navigate(`/room/${code}`, { replace: true }))
      .catch(() => setFailed(true));
  }, [configured, name, attempt, navigate]);

  if (!configured) return <NotConfigured />;
  if (!name) return <Navigate to="/name?next=%2Fnew" replace />;

  return (
    <PlaceholderScreen title="Start a table">
      {failed ? (
        <>
          <p role="alert">Couldn’t reach the pub. Check your connection and try again.</p>
          <Button
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        <p role="status">Wiping down a table…</p>
      )}
    </PlaceholderScreen>
  );
}
