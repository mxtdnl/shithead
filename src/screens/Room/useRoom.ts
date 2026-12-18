import { onValue, ref } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import {
  connect,
  hostMigration,
  joinRoom,
  referee,
  roomPath,
  serverNow,
  setHost,
  trackPresence,
  watchServerTime,
  TAKEOVER_MS,
  type DbMeta,
  type DbPresenceMap,
  type DbSeats,
  type JoinRefusal,
  type NetContext,
} from '../../net';

export type RoomState =
  | { kind: 'joining' }
  | { kind: 'refused'; reason: JoinRefusal }
  | { kind: 'error' }
  | { kind: 'gone' }
  | {
      kind: 'seated';
      ctx: NetContext;
      meta: DbMeta;
      seats: DbSeats;
      presence: DbPresenceMap;
    };

/** How often to re-check host migration while someone is offline. */
const MIGRATION_TICK_MS = 1_000;

/**
 * Joins the room (or resumes your seat), then follows meta, seats and presence and
 * reports your own presence. The referee applies host migration (BUILD_PLAN.md §3.6).
 */
export function useRoom(code: string, name: string, takeoverMs = TAKEOVER_MS) {
  const [state, setState] = useState<RoomState>({ kind: 'joining' });
  const [attempt, setAttempt] = useState(0);
  const leaving = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const cleanups: (() => void)[] = [];
    let ctx: NetContext | null = null;
    let meta: DbMeta | null = null;
    let seats: DbSeats | null = null;
    let presence: DbPresenceMap = {};
    let loaded = { meta: false, seats: false };

    const publish = () => {
      if (cancelled || !ctx || leaving.current) return;
      if (!loaded.meta || !loaded.seats) return;
      const seated = Object.values(seats ?? {}).some((s) => s?.uid === ctx?.uid && !s.left);
      if (!meta || !seated) {
        setState({ kind: 'gone' });
        return;
      }
      setState({ kind: 'seated', ctx, meta, seats: seats ?? {}, presence });
    };

    connect(name)
      .then(async (c) => {
        const result = await joinRoom(c, code);
        if (cancelled) return;
        if (!result.ok) {
          setState({ kind: 'refused', reason: result.reason });
          return;
        }
        ctx = c;
        watchServerTime(c.db);
        const listen = <T>(path: string, set: (v: T) => void) => {
          cleanups.push(
            onValue(
              ref(c.db, roomPath(code, path)),
              (snap) => {
                set(snap.val() as T);
                publish();
              },
              // Losing read access means we are no longer a member.
              () => {
                if (!cancelled && !leaving.current) setState({ kind: 'gone' });
              },
            ),
          );
        };
        listen<DbMeta | null>('meta', (v) => {
          meta = v;
          loaded = { ...loaded, meta: true };
        });
        listen<DbSeats | null>('seats', (v) => {
          seats = v;
          loaded = { ...loaded, seats: true };
        });
        listen<DbPresenceMap | null>('presence', (v) => {
          presence = v ?? {};
        });
        cleanups.push(trackPresence(c.db, code, c.uid));

        // Host migration: the referee takes over from a host who has been away too long.
        const timer = setInterval(() => {
          if (!ctx || !meta || leaving.current) return;
          if (referee(seats, presence) !== ctx.uid) return;
          const next = hostMigration(meta, seats, presence, serverNow(ctx.db), takeoverMs);
          if (next === ctx.uid) setHost(ctx, code, ctx.uid).catch(() => undefined);
        }, MIGRATION_TICK_MS);
        cleanups.push(() => clearInterval(timer));
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });

    return () => {
      cancelled = true;
      for (const cleanup of cleanups.splice(0)) cleanup();
    };
  }, [code, name, attempt, takeoverMs]);

  return {
    state,
    retry: () => {
      setState({ kind: 'joining' });
      setAttempt((n) => n + 1);
    },
    /** Stops reacting to our own departure while leaveRoom runs. */
    markLeaving: () => {
      leaving.current = true;
    },
  };
}
