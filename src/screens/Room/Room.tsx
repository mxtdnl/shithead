import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { addBot, leaveRoom, removeBot, startGame, TAKEOVER_MS, type JoinRefusal } from '../../net';
import { normaliseCode } from '../../net/types';
import { storedName } from '../../state';
import { Button, PlaceholderScreen, ToastProvider, useToast } from '../../ui';
import { Lobby } from './Lobby';
import { useRoom } from './useRoom';

const REFUSALS: Record<JoinRefusal, { title: string; body: string }> = {
  'not-found': {
    title: 'Wrong table',
    body: 'There’s no table with that code. Check the letters and try again.',
  },
  full: {
    title: 'Table’s full',
    body: 'Five’s the limit at this table. Try again when a chair comes free.',
  },
  playing: {
    title: 'Game in progress',
    body: 'There’s a game on at that table. Pull up a chair between rounds.',
  },
};

const TEST_HOOKS = import.meta.env.DEV || import.meta.env.MODE === 'emulator';

/** ?takeoverMs= (development and emulator builds only). */
function readTakeoverMs(): number {
  if (!TEST_HOOKS) return TAKEOVER_MS;
  const raw = new URLSearchParams(window.location.search).get('takeoverMs');
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n > 0 ? n : TAKEOVER_MS;
}

/** /room/:code — joins (via the Name screen if needed) and shows the lobby. Lazy-loaded. */
export function Room() {
  const { code: raw = '' } = useParams();
  const code = normaliseCode(raw);
  const [name] = useState(storedName);

  if (!code) return <Refused reason="not-found" />;
  if (!name) return <Navigate to={`/name?next=${encodeURIComponent(`/room/${code}`)}`} replace />;
  return (
    <ToastProvider>
      <RoomSession code={code} name={name} />
    </ToastProvider>
  );
}

function Refused({ reason }: { reason: JoinRefusal }) {
  const { title, body } = REFUSALS[reason];
  return (
    <PlaceholderScreen title={title}>
      <p>{body}</p>
    </PlaceholderScreen>
  );
}

function RoomSession({ code, name }: { code: string; name: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [takeoverMs] = useState(readTakeoverMs);
  const { state, retry, markLeaving } = useRoom(code, name, takeoverMs);
  const [busy, setBusy] = useState(false);

  switch (state.kind) {
    case 'joining':
      return (
        <PlaceholderScreen title={`Table ${code}`}>
          <p role="status">Pulling up a chair…</p>
        </PlaceholderScreen>
      );
    case 'refused':
      return <Refused reason={state.reason} />;
    case 'gone':
      return (
        <PlaceholderScreen title={`Table ${code}`}>
          <p>That table’s been cleared away.</p>
        </PlaceholderScreen>
      );
    case 'error':
      return (
        <PlaceholderScreen title={`Table ${code}`}>
          <p role="alert">Lost the connection. Check it and try again.</p>
          <Button onClick={retry}>Try again</Button>
        </PlaceholderScreen>
      );
  }

  const { ctx } = state;
  const act = (action: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    action()
      .catch(() => toast.show(failure, 'error'))
      .finally(() => setBusy(false));
  };

  return (
    <Lobby
      code={code}
      myUid={ctx.uid}
      meta={state.meta}
      seats={state.seats}
      presence={state.presence}
      busy={busy}
      onAddBot={() => act(() => addBot(ctx, code), 'Couldn’t add a bot. Try again.')}
      onRemoveBot={(seat) => act(() => removeBot(ctx, code, seat), 'Couldn’t remove the bot.')}
      onStart={() => act(() => startGame(ctx, code), 'Couldn’t start the game. Try again.')}
      onLeave={() => {
        markLeaving();
        setBusy(true);
        leaveRoom(ctx, code)
          .catch(() => undefined)
          .finally(() => navigate('/'));
      }}
    />
  );
}
