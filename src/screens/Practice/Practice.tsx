import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { chooseFirstSeat, createRng, shitheads, type Rng } from '../../engine';
import { BotRunner, LocalDriver, type LocalSeat } from '../../drivers';
import { Button, TextInput } from '../../ui';
import { Table } from '../Table/Table';
import styles from './Practice.module.css';

/*
 * /practice — a local game against the house bots. No network, no Firebase.
 * In development and emulator (e2e) builds only:
 *   ?seed=N   deterministic deals and bot decisions
 *   ?think=N  bot think time in ms (default 700–1200)
 */

/** The house bots, in the order they take their seats. */
export const BOT_NAMES = ['Barney', 'Mabel', 'Reg', 'Dot'] as const;

const NAME_KEY = 'shithead.name';
const MAX_NAME = 20;
const TEST_HOOKS = import.meta.env.DEV || import.meta.env.MODE === 'emulator';

export interface PracticeParams {
  seed: number | null;
  thinkMs: number | null;
}

/** Reads ?seed= and ?think= (honoured in development and emulator builds only). */
export function readPracticeParams(search: string, enabled = TEST_HOOKS): PracticeParams {
  if (!enabled) return { seed: null, thinkMs: null };
  const params = new URLSearchParams(search);
  const int = (name: string) => {
    const raw = params.get(name);
    const n = raw === null || raw.trim() === '' ? NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  };
  return { seed: int('seed'), thinkMs: int('think') };
}

/** The table's seats: you, then `bots` house bots. */
export function practiceSeats(name: string, bots: number): LocalSeat[] {
  const n = Math.min(4, Math.max(1, Math.trunc(bots)));
  return [
    { name: name.trim().slice(0, MAX_NAME) },
    ...BOT_NAMES.slice(0, n).map((bot) => ({ name: bot, kind: 'bot' as const })),
  ];
}

/** "Barney joins you by the fire.", "Barney, Mabel and Reg join you by the fire." */
export function companyLine(bots: number): string {
  const names = BOT_NAMES.slice(0, Math.min(4, Math.max(1, bots)));
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${list} ${names.length === 1 ? 'joins' : 'join'} you by the fire.`;
}

function storedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function storeName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Private browsing: the name just isn't remembered.
  }
}

interface Game {
  driver: LocalDriver;
  seats: LocalSeat[];
  number: number;
  /** Bot decisions (seeded in tests). */
  botRng: Rng | undefined;
}

declare global {
  interface Window {
    /** Development and e2e builds: the practice game's driver. */
    __practice?: { driver: LocalDriver };
  }
}

export function Practice() {
  const [params] = useState(() => readPracticeParams(window.location.search));
  const [game, setGame] = useState<Game | null>(null);

  const start = (name: string, bots: number) => {
    storeName(name.trim());
    const seats = practiceSeats(name, bots);
    const seed = params.seed;
    setGame({
      driver: new LocalDriver({ seats, seed: seed ?? undefined }),
      seats,
      number: 1,
      botRng: seed === null ? undefined : createRng(seed + 1),
    });
  };

  if (!game) return <PracticeSetup onStart={start} />;
  return <PracticeTable game={game} thinkMs={params.thinkMs} onRematch={setGame} />;
}

function PracticeTable({
  game,
  thinkMs,
  onRematch,
}: {
  game: Game;
  thinkMs: number | null;
  onRematch: (next: Game) => void;
}) {
  const navigate = useNavigate();
  const { driver } = game;

  useEffect(() => {
    if (TEST_HOOKS) window.__practice = { driver };
    const runner = new BotRunner(driver, {
      rng: game.botRng,
      thinkMs: thinkMs ?? undefined,
    });
    return () => runner.dispose();
  }, [driver, game.botRng, thinkMs]);

  const rematch = () => {
    const { state } = driver.value;
    const first = chooseFirstSeat({
      order: state.order,
      previousShitheads: shitheads(state),
      rng: driver.rng,
    });
    driver.dispose();
    onRematch({
      ...game,
      driver: new LocalDriver({
        seats: game.seats,
        rng: driver.rng,
        firstSeat: state.order.indexOf(first),
      }),
      number: game.number + 1,
    });
  };

  const leave = () => {
    driver.dispose();
    navigate('/');
  };

  return <Table key={game.number} driver={driver} onRematch={rematch} onLeave={leave} />;
}

function PracticeSetup({ onStart }: { onStart: (name: string, bots: number) => void }) {
  const [name, setName] = useState(storedName);
  const [bots, setBots] = useState(1);
  const [error, setError] = useState<string | undefined>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === '') {
      setError('The landlord needs a name for the slate.');
      return;
    }
    onStart(name, bots);
  };

  return (
    <main className={styles.page}>
      <form className={styles.panel} onSubmit={submit} noValidate>
        <h1 className={styles.title}>Practice</h1>
        <p className={styles.intro}>A quiet game against the house bots. No one's watching.</p>

        <TextInput
          label="Your name"
          name="name"
          autoComplete="nickname"
          maxLength={MAX_NAME}
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            setError(undefined);
          }}
        />

        <fieldset className={styles.bots}>
          <legend className={styles.legend}>Bots at the table</legend>
          <div className={styles.choices}>
            {[1, 2, 3, 4].map((n) => (
              <label key={n} className={styles.choice}>
                <input
                  type="radio"
                  name="bots"
                  value={n}
                  checked={bots === n}
                  onChange={() => setBots(n)}
                  className={styles.radio}
                />
                <span className={styles.choiceLabel}>{n}</span>
              </label>
            ))}
          </div>
          <p className={styles.hint}>{companyLine(bots)}</p>
        </fieldset>

        <Button type="submit" fullWidth>
          Deal me in
        </Button>
        <Link className={styles.back} to="/">
          Back to the bar
        </Link>
      </form>
    </main>
  );
}
