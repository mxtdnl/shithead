import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { createRng, type SeatId } from '../../engine';
import { BotRunner } from '../../drivers';
import { FirebaseDriver, startLiveGame } from '../../drivers/FirebaseDriver';
import {
  addBot,
  leaveRoom,
  removeBot,
  scoreboard,
  seatOf,
  startReferee,
  type JoinRefusal,
  type NetContext,
  type StartResult,
} from '../../net';
import { firebaseConfigured } from '../../net/config';
import { normaliseCode } from '../../net/types';
import { NotConfigured } from './NotConfigured';
import { readRoomParams, type RoomParams } from './params';
import { storedName } from '../../state';
import {
  Button,
  ConnectionBanner,
  PlaceholderScreen,
  ToastProvider,
  useDocumentTitle,
  useToast,
  type ScoreRow,
} from '../../ui';
import { Table } from '../Table/Table';
import { Lobby } from './Lobby';
import { useChat } from './useChat';
import { useConnectionLost } from './useConnection';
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

const START_REFUSALS: Record<Extract<StartResult, { ok: false }>['reason'], string> = {
  'not-host': 'Only the host can deal.',
  'too-few': 'Needs at least two at the table — invite a friend or add a bot.',
  'in-progress': 'There’s already a game on.',
  gone: 'That table’s been cleared away.',
};

const TEST_HOOKS = import.meta.env.DEV || import.meta.env.MODE === 'emulator';

declare global {
  interface Window {
    /** Development and e2e builds: the live table's driver. */
    __room?: { driver: FirebaseDriver };
  }
}

/** /room/:code — joins (via the Name screen if needed), then the lobby or the table. Lazy-loaded. */
export function Room() {
  const { code: raw = '' } = useParams();
  const code = normaliseCode(raw);
  const [name] = useState(storedName);

  if (!firebaseConfigured()) return <NotConfigured />;
  if (!code) return <Refused reason="not-found" />;
  if (!name) {
    const next = `/room/${code}${window.location.search}`;
    return <Navigate to={`/name?next=${encodeURIComponent(next)}`} replace />;
  }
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
  const [params] = useState(() => readRoomParams(window.location.search));
  const { state, retry, markLeaving } = useRoom(code, name);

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
  return <Seated code={code} params={params} room={state} markLeaving={markLeaving} />;
}

type SeatedState = Extract<ReturnType<typeof useRoom>['state'], { kind: 'seated' }>;

function Seated({
  code,
  params,
  room,
  markLeaving,
}: {
  code: string;
  params: RoomParams;
  room: SeatedState;
  markLeaving: () => void;
}) {
  useDocumentTitle(`Table ${code}`);
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { ctx, meta, seats, presence, game, results } = room;
  const driver = useLiveDriver(ctx, code, params);
  const chat = useChat(ctx, code);
  const connectionLost = useConnectionLost(ctx.db);

  const scores: ScoreRow[] = useMemo(
    () =>
      scoreboard(results).map(({ id, name, wins, shitheads, games }) => ({
        id,
        name,
        wins,
        shitheads,
        games,
      })),
    [results],
  );

  const act = (action: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    action()
      .catch(() => toast.show(failure, 'error'))
      .finally(() => setBusy(false));
  };

  const deal = () =>
    act(async () => {
      const rng = params.seed === null ? undefined : createRng(params.seed + meta.gameNumber);
      const result = await startLiveGame(ctx, code, { rng });
      if (!result.ok) toast.show(START_REFUSALS[result.reason], 'error');
    }, 'Couldn’t deal. Try again.');

  const leave = () => {
    markLeaving();
    setBusy(true);
    leaveRoom(ctx, code)
      .catch(() => undefined)
      .finally(() => navigate('/'));
  };

  const mySeat: SeatId | null = seatOf(seats, ctx.uid);
  const atTable =
    meta.status !== 'lobby' && game !== null && mySeat !== null && game.order.includes(mySeat);

  const banner = <ConnectionBanner lost={connectionLost} />;
  if (atTable) {
    return (
      <>
        {banner}
        <Table
          key={meta.gameNumber}
          driver={driver}
          roomCode={code}
          scores={scores}
          chat={chat}
          onRematch={meta.hostUid === ctx.uid ? deal : undefined}
          onLeave={leave}
          confirmLeave
        />
      </>
    );
  }

  return (
    <>
      {banner}
      <Lobby
        code={code}
        myUid={ctx.uid}
        meta={meta}
        seats={seats}
        presence={presence}
        scores={scores}
        busy={busy}
        onAddBot={() => act(() => addBot(ctx, code), 'Couldn’t add a bot. Try again.')}
        onRemoveBot={(seat) => act(() => removeBot(ctx, code, seat), 'Couldn’t remove the bot.')}
        onStart={deal}
        onLeave={leave}
      />
    </>
  );
}

/**
 * The room's FirebaseDriver for as long as you are seated, and the referee's duties
 * (bots, takeovers, host migration, results) while roles.referee picks this client.
 */
function useLiveDriver(ctx: NetContext, code: string, params: RoomParams): FirebaseDriver {
  const { takeoverMs, seed, thinkMs } = params;
  const driver = useMemo(
    () => new FirebaseDriver({ ctx, code, takeoverMs, autoStart: false }),
    [ctx, code, takeoverMs],
  );

  useEffect(() => {
    const stopDriver = driver.start();
    if (TEST_HOOKS) window.__room = { driver };
    const stopReferee = startReferee({
      ctx,
      code,
      takeoverMs,
      runBots: () => {
        const runner = new BotRunner(driver, {
          rng: seed === null ? undefined : createRng(seed + 1),
          thinkMs: thinkMs ?? undefined,
        });
        return () => runner.dispose();
      },
    });
    return () => {
      stopReferee();
      stopDriver();
      if (TEST_HOOKS && window.__room?.driver === driver) delete window.__room;
    };
  }, [ctx, code, driver, takeoverMs, seed, thinkMs]);

  return driver;
}
