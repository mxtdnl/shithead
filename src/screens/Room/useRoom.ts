import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../engine';
import {
  connect,
  joinRoom,
  seatOf,
  trackPresence,
  watchReclaim,
  watchRoom,
  watchServerTime,
  type DbMeta,
  type DbPresenceMap,
  type DbResults,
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
      game: GameState | null;
      results: DbResults;
    };

/**
 * Joins the room (or resumes your seat after a reload), then follows meta, seats, presence,
 * the game and results, and reports your own presence. When you come back online to a seat
 * the landlord took over, watchReclaim hands it back to you (BUILD_PLAN.md §3.6).
 */
export function useRoom(code: string, name: string) {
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
    let game: GameState | null = null;
    let results: DbResults = {};
    let loaded = { meta: false, seats: false };

    const publish = () => {
      if (cancelled || !ctx || leaving.current) return;
      if (!loaded.meta || !loaded.seats) return;
      if (!meta || !seatOf(seats, ctx.uid)) {
        setState({ kind: 'gone' });
        return;
      }
      setState({ kind: 'seated', ctx, meta, seats: seats ?? {}, presence, game, results });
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
        cleanups.push(
          watchRoom(
            c.db,
            code,
            {
              meta: (v) => {
                meta = v;
                loaded = { ...loaded, meta: true };
                publish();
              },
              seats: (v) => {
                seats = v;
                loaded = { ...loaded, seats: true };
                publish();
              },
              presence: (v) => {
                presence = v ?? {};
                publish();
              },
              game: (v) => {
                game = v;
                publish();
              },
              results: (v) => {
                results = v ?? {};
                publish();
              },
            },
            // Losing read access means we are no longer a member.
            () => {
              if (!cancelled && !leaving.current) setState({ kind: 'gone' });
            },
          ),
        );
        cleanups.push(trackPresence(c.db, code, c.uid));
        cleanups.push(watchReclaim(c, code));
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });

    return () => {
      cancelled = true;
      for (const cleanup of cleanups.splice(0)) cleanup();
    };
  }, [code, name, attempt]);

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
