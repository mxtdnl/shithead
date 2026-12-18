import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { chooseFirstSeat, shitheads, type SeatId } from '../../engine';
import { LocalDriver, type DriverSnapshot } from '../../drivers';
import { Button, type ScoreRow } from '../../ui';
import { Table } from '../Table/Table';
import styles from './DevTable.module.css';

/*
 * /dev/table — development and test builds only (src/routes.tsx).
 * A LocalDriver game for 2–5 seats where you can sit in any chair.
 *   ?seed=N     deterministic deal (default: random)
 *   ?players=N  2–5 (default 3)
 *   ?viewer=N   the seat you start in (default 0)
 *   ?follow=0   stay in your chair instead of following the turn
 */

const NAMES = ['Sam', 'Alex', 'Priya', 'Jo', 'Robin'] as const;

const randomSeed = () => Math.floor(Math.random() * 1_000_000);

export interface DevTableParams {
  seed: number;
  players: number;
  viewer: number;
  follow: boolean;
}

function intParam(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name);
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : null;
}

/** Reads the dev table's query string, clamping to sane values. */
export function readDevParams(search: string, randomSeed: () => number): DevTableParams {
  const params = new URLSearchParams(search);
  const players = Math.min(5, Math.max(2, intParam(params, 'players') ?? 3));
  const viewer = Math.min(players - 1, Math.max(0, intParam(params, 'viewer') ?? 0));
  return {
    seed: intParam(params, 'seed') ?? randomSeed(),
    players,
    viewer,
    follow: params.get('follow') !== '0',
  };
}

/** The seat that should be looking at the table when following the turn. */
export function followSeat(snapshot: DriverSnapshot): SeatId | null {
  const { state, viewerSeat } = snapshot;
  if (state.phase === 'play') return state.turn !== viewerSeat ? state.turn : null;
  if (state.phase === 'rearrange' && state.players[viewerSeat].ready) {
    return state.order.find((s) => !state.players[s].ready) ?? null;
  }
  return null;
}

declare global {
  interface Window {
    /** For e2e tests: the dev table's current driver. */
    __devTable?: { driver: LocalDriver; snapshot: () => DriverSnapshot };
  }
}

interface Game {
  driver: LocalDriver;
  number: number;
}

export function DevTable() {
  const navigate = useNavigate();
  const [params] = useState(() => readDevParams(window.location.search, randomSeed));
  const seats = useMemo(
    () => NAMES.slice(0, params.players).map((name) => ({ name })),
    [params.players],
  );
  const [game, setGame] = useState<Game>(() => ({
    driver: new LocalDriver({ seats, viewer: params.viewer, seed: params.seed }),
    number: 1,
  }));
  const [follow, setFollow] = useState(params.follow);
  const [snapshot, setSnapshot] = useState<DriverSnapshot>(() => game.driver.value);
  const [scores, setScores] = useState<ScoreRow[]>(() =>
    seats.map((s) => ({ name: s.name, wins: 0, shitheads: 0, games: 0 })),
  );

  const { driver } = game;

  useEffect(() => {
    window.__devTable = { driver, snapshot: () => driver.value };
    let recorded = false;
    const off = driver.subscribe((snap) => {
      setSnapshot(snap);
      // Chalk up the result once per game.
      const { state } = snap;
      if (state.phase !== 'finished' || recorded) return;
      recorded = true;
      const losers = new Set(shitheads(state));
      setScores((rows) =>
        rows.map((row, i) => {
          const seat = state.order[i];
          return {
            ...row,
            games: row.games + 1,
            wins: row.wins + (seat === state.winner ? 1 : 0),
            shitheads: row.shitheads + (seat && losers.has(seat) ? 1 : 0),
          };
        }),
      );
    });
    // No dispose here: StrictMode re-runs effects; replaced drivers are disposed below.
    return off;
  }, [driver]);

  // Follow the turn: sit in the chair of whoever has to act.
  useEffect(() => {
    if (!follow) return;
    const seat = followSeat(snapshot);
    if (seat) queueMicrotask(() => driver.setViewerSeat(seat));
  }, [follow, snapshot, driver]);

  const rematch = () => {
    const { state } = driver.value;
    const first = chooseFirstSeat({
      order: state.order,
      previousShitheads: shitheads(state),
      rng: driver.rng,
    });
    driver.dispose();
    setGame((g) => ({
      driver: new LocalDriver({
        seats,
        viewer: state.order.indexOf(driver.value.viewerSeat),
        rng: driver.rng,
        firstSeat: state.order.indexOf(first),
      }),
      number: g.number + 1,
    }));
  };

  const newGame = () => {
    driver.dispose();
    setGame((g) => ({
      driver: new LocalDriver({ seats, viewer: params.viewer, rng: driver.rng }),
      number: g.number + 1,
    }));
  };

  const { state, viewerSeat } = snapshot;

  return (
    <Table
      key={game.number}
      driver={driver}
      onRematch={rematch}
      onLeave={() => navigate('/')}
      roomCode="SNUG"
      scores={scores}
    >
      <details className={styles.panel}>
        <summary className={styles.summary}>Dev table</summary>
        <div className={styles.body}>
          <p className={styles.meta}>{`Seed ${params.seed} · game ${game.number}`}</p>
          <div className={styles.seats} role="group" aria-label="Play as">
            {state.order.map((seat, i) => (
              <Button
                key={seat}
                variant={seat === viewerSeat ? 'primary' : 'secondary'}
                aria-pressed={seat === viewerSeat}
                onClick={() => {
                  setFollow(false);
                  driver.setViewerSeat(seat);
                }}
              >
                {seats[i]?.name ?? seat}
              </Button>
            ))}
          </div>
          <label className={styles.check}>
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
            Follow the turn
          </label>
          <Button variant="ghost" onClick={newGame}>
            New game
          </Button>
        </div>
      </details>
    </Table>
  );
}
