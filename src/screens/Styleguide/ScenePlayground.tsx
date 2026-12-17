import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card as CardCode, PileRequirement, Rank } from '../../engine';
import {
  Button,
  Card,
  RANK_WORDS,
  TableScene,
  useToast,
  type MotionCue,
  type SceneSeat,
} from '../../ui';
import styles from './Styleguide.module.css';

/*
 * A fake table for the styleguide: hand-written state changes, not the engine,
 * so every motion can be triggered on demand.
 */

const RANKS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['C', 'D', 'H', 'S'] as const;
const NAMES = ['You', 'Sam', 'Alex', 'Priya', 'Jo'] as const;
const VIEWER = 0;

/** A fixed, well-mixed deck so the scene looks the same every visit. */
function fakeDeck(): CardCode[] {
  const deck = RANKS.flatMap((r) => SUITS.map((s) => `${r}${s}` as CardCode));
  let seed = 7;
  for (let i = deck.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [deck[i], deck[j]] = [deck[j] as CardCode, deck[i] as CardCode];
  }
  return deck;
}

interface FakeSeat {
  hand: CardCode[];
  up: (CardCode | null)[];
  down: (CardCode | null)[];
}

interface FakeTable {
  players: number;
  seats: FakeSeat[];
  stock: CardCode[];
  pile: CardCode[];
  burned: number;
  turn: number;
  cue: MotionCue | null;
}

let cueId = 0;
type CueBody = MotionCue extends infer C ? (C extends MotionCue ? Omit<C, 'id'> : never) : never;
const nextCue = (cue: CueBody): MotionCue => ({ ...cue, id: ++cueId }) as MotionCue;

function emptyTable(players: number): FakeTable {
  return {
    players,
    seats: Array.from({ length: players }, () => ({ hand: [], up: [], down: [] })),
    stock: fakeDeck(),
    pile: [],
    burned: 0,
    turn: VIEWER,
    cue: null,
  };
}

function dealt(players: number): FakeTable {
  const deck = fakeDeck();
  const seats: FakeSeat[] = Array.from({ length: players }, () => ({ hand: [], up: [], down: [] }));
  const take = () => deck.shift() as CardCode;
  for (const seat of seats) seat.down = [take(), take(), take()];
  for (const seat of seats) seat.up = [take(), take(), take()];
  for (const seat of seats) seat.hand = [take(), take(), take()];
  return { players, seats, stock: deck, pile: [], burned: 0, turn: VIEWER, cue: null };
}

/** The opening scene: dealt, with a few cards already on the pile and in the fire. */
function opening(players: number): FakeTable {
  const t = dealt(players);
  const pile = t.stock.splice(0, 3);
  return { ...t, pile, burned: 8, turn: 1 };
}

function requirementOf(pile: readonly CardCode[]): PileRequirement {
  // Display only: the real rule lives in the engine.
  const top = pile[pile.length - 1];
  const hiddenByThree = top?.[0] === '3';
  const eff = [...pile].reverse().find((c) => c[0] !== '3');
  if (!eff) return { kind: 'any', hiddenByThree };
  const rank = eff[0] as Rank;
  if (rank === '2') return { kind: 'any', rank, hiddenByThree };
  if (rank === '7') return { kind: 'sevenOrLower', rank, hiddenByThree };
  return { kind: 'beat', rank, hiddenByThree };
}

function withSeat(t: FakeTable, i: number, seat: FakeSeat): FakeSeat[] {
  return t.seats.map((s, k) => (k === i ? seat : s));
}

/** Takes a card of this rank out of the stock, else makes up any card not in play. */
function findRank(t: FakeTable, rank: Rank, avoid: readonly CardCode[] = []): CardCode {
  const inStock = t.stock.find((c) => c[0] === rank && !avoid.includes(c));
  if (inStock) return inStock;
  const inPlay = new Set([
    ...t.pile,
    ...avoid,
    ...t.seats.flatMap((s) => [...s.hand, ...s.up, ...s.down].filter(Boolean)),
  ]);
  return (SUITS.map((s) => `${rank}${s}` as CardCode).find((c) => !inPlay.has(c)) ??
    `${rank}S`) as CardCode;
}

function ViewerCards({ seat }: { seat: FakeSeat }) {
  return (
    <div className={styles.viewerCards}>
      <div className={styles.tableCards} aria-label="Your table cards" role="group">
        {[0, 1, 2].map((k) => {
          const down = seat.down[k];
          const up = seat.up[k];
          return (
            <div key={k} className={styles.cardStack}>
              {down && (
                <span data-zone="down" className={styles.downSlot}>
                  <Card
                    faceDown
                    size="table"
                    motionKey={`down:${VIEWER}:${k}`}
                    label={`Face-down card ${k + 1} of 3`}
                  />
                </span>
              )}
              {up && (
                <span data-zone="up" className={styles.upSlot}>
                  <Card card={up} size="table" />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div
        className={styles.hand}
        data-zone="hand"
        role="group"
        aria-label="Your hand"
        style={{ '--hand-count': seat.hand.length } as CSSProperties}
      >
        {seat.hand.map((card) => (
          <Card key={card} card={card} size="hand" className={styles.handCard} />
        ))}
      </div>
    </div>
  );
}

export function ScenePlayground() {
  const [table, setTable] = useState<FakeTable>(() => opening(4));
  const toast = useToast();
  const timer = useRef<number | undefined>(undefined);
  const measure =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('hearthPerf');

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const viewer = table.seats[VIEWER] as FakeSeat;
  const opponent = 1;

  /** Runs a second step once the first has had time to land. */
  const then = (ms: number, fn: () => void) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(fn, ms);
  };

  const setPlayers = (players: number) => {
    window.clearTimeout(timer.current);
    setTable(opening(players));
  };

  const deal = () => {
    const n = table.players;
    setTable(emptyTable(n));
    then(50, () => {
      const order = Array.from({ length: n }, (_, i) => (i + 1) % n);
      setTable({ ...dealt(n), cue: nextCue({ kind: 'deal', order }) });
    });
  };

  const play = () =>
    setTable((t) => {
      const seat = t.seats[VIEWER] as FakeSeat;
      const card = seat.hand.find((c) => c[0] !== 'T') ?? seat.hand[0];
      if (!card) return t;
      return {
        ...t,
        seats: withSeat(t, VIEWER, { ...seat, hand: seat.hand.filter((c) => c !== card) }),
        pile: [...t.pile, card],
        turn: VIEWER,
        cue: nextCue({ kind: 'play', seat: VIEWER }),
      };
    });

  const opponentPlays = () =>
    setTable((t) => {
      const seat = t.seats[opponent] as FakeSeat;
      const k = seat.up.findIndex(Boolean);
      if (k >= 0) {
        const card = seat.up[k] as CardCode;
        return {
          ...t,
          seats: withSeat(t, opponent, {
            ...seat,
            up: seat.up.map((c, i) => (i === k ? null : c)),
          }),
          pile: [...t.pile, card],
          turn: opponent,
          cue: nextCue({ kind: 'play', seat: opponent }),
        };
      }
      // From the hidden hand: any card from the stock stands in for it.
      const [card, ...stock] = t.stock;
      if (!card) return t;
      return {
        ...t,
        stock,
        pile: [...t.pile, card],
        turn: opponent,
        cue: nextCue({ kind: 'play', seat: opponent }),
      };
    });

  const draw = () =>
    setTable((t) => {
      const [card, ...stock] = t.stock;
      if (!card) return t;
      const seat = t.seats[VIEWER] as FakeSeat;
      return {
        ...t,
        stock,
        seats: withSeat(t, VIEWER, { ...seat, hand: [...seat.hand, card] }),
        cue: nextCue({ kind: 'draw', seat: VIEWER, count: 1 }),
      };
    });

  const pickup = (who: number) =>
    setTable((t) => {
      if (t.pile.length === 0) return t;
      if (who === VIEWER) {
        const seat = t.seats[VIEWER] as FakeSeat;
        return {
          ...t,
          seats: withSeat(t, VIEWER, { ...seat, hand: [...seat.hand, ...t.pile] }),
          pile: [],
          cue: nextCue({ kind: 'pickup', seat: VIEWER }),
        };
      }
      return { ...t, pile: [], turn: who, cue: nextCue({ kind: 'pickup', seat: who }) };
    });

  /** Puts a card of `rank` in the viewer's hand (drawn from the stock), then calls `next`. */
  const ensureInHand = (rank: Rank, next: () => void, avoid: readonly CardCode[] = []) => {
    if (viewer.hand.some((c) => c[0] === rank)) {
      next();
      return;
    }
    setTable((t) => {
      const card = findRank(t, rank, avoid);
      const seat = t.seats[VIEWER] as FakeSeat;
      return {
        ...t,
        stock: t.stock.filter((c) => c !== card),
        seats: withSeat(t, VIEWER, { ...seat, hand: [...seat.hand, card] }),
        cue: nextCue({ kind: 'draw', seat: VIEWER, count: 1 }),
      };
    });
    then(400, next);
  };

  const burnWith = (rank: Rank, quartet: boolean) =>
    setTable((t) => {
      const seat = t.seats[VIEWER] as FakeSeat;
      const played = seat.hand.filter((c) => c[0] === rank).slice(0, 1);
      if (played.length === 0) return t;
      return {
        ...t,
        seats: withSeat(t, VIEWER, {
          ...seat,
          hand: seat.hand.filter((c) => !played.includes(c)),
        }),
        burned: t.burned + t.pile.length + played.length,
        pile: [],
        turn: VIEWER,
        cue: nextCue({ kind: 'burn', seat: VIEWER, quartet }),
      };
    });

  const burn = () =>
    ensureInHand('T', () => {
      burnWith('T', false);
      toast.show('Into the fire!', 'info');
    });

  const quartetBurn = () => {
    // Sam lays three nines from the hand; you add the fourth.
    const rank: Rank = '9';
    const haveOne = viewer.hand.find((c) => c[0] === rank);
    setTable((t) => {
      const mine = haveOne ?? findRank(t, rank);
      const three = SUITS.map((s) => `${rank}${s}` as CardCode).filter((c) => c !== mine);
      const strip = (cards: (CardCode | null)[]) =>
        cards.map((c) => (c && three.includes(c) ? null : c));
      const seats = t.seats.map((s, i) => {
        const hand = s.hand.filter((c) => !three.includes(c));
        return {
          hand: i === VIEWER && !haveOne ? [...hand, mine] : hand,
          up: strip(s.up),
          down: strip(s.down),
        };
      });
      return {
        ...t,
        stock: t.stock.filter((c) => c !== mine && !three.includes(c)),
        pile: [...t.pile.filter((c) => !three.includes(c) && c !== mine), ...three],
        seats,
        turn: opponent,
        cue: nextCue({ kind: 'play', seat: opponent }),
      };
    });
    then(700, () => {
      burnWith(rank, true);
      toast.show('Four of a kind — into the fire!', 'info');
    });
  };

  const flip = (failed: boolean) =>
    setTable((t) => {
      const seat = t.seats[VIEWER] as FakeSeat;
      const slot = seat.down.findIndex(Boolean);
      if (slot < 0) return t;
      const card = seat.down[slot] as CardCode;
      const down = seat.down.map((c, i) => (i === slot ? null : c));
      const cue = nextCue({ kind: 'flip', seat: VIEWER, slot, card, failed });
      if (!failed) {
        return {
          ...t,
          seats: withSeat(t, VIEWER, { ...seat, down }),
          pile: [...t.pile, card],
          cue,
        };
      }
      return {
        ...t,
        seats: withSeat(t, VIEWER, { ...seat, down, hand: [...seat.hand, ...t.pile, card] }),
        pile: [],
        cue,
      };
    });

  const downFail = () => {
    flip(true);
    const card = viewer.down.find(Boolean);
    if (card) toast.show(`You turned a ${RANK_WORDS[card[0] as Rank]}. Pick up!`, 'error');
  };

  const sceneSeats: SceneSeat[] = table.seats.map((s, i) => ({
    name: NAMES[i] ?? `Seat ${i + 1}`,
    presence: i === 3 ? 'away' : 'online',
    awaySecondsLeft: i === 3 ? 42 : undefined,
    isBot: i === 2,
    handCount: s.hand.length,
    downCount: s.down.filter(Boolean).length,
    upcards: s.up.filter((c): c is CardCode => c !== null),
  }));

  const noDown = !viewer.down.some(Boolean);

  return (
    <div className={styles.scenePlayground}>
      <div className={styles.sceneControls}>
        <div className={styles.controlGroup} role="group" aria-label="Players">
          {[2, 3, 4, 5].map((n) => (
            <Button
              key={n}
              variant={table.players === n ? 'primary' : 'secondary'}
              aria-pressed={table.players === n}
              onClick={() => setPlayers(n)}
            >
              {`${n} players`}
            </Button>
          ))}
        </div>
        <div className={styles.controlGroup} role="group" aria-label="Motion">
          <Button variant="secondary" onClick={deal}>
            Deal
          </Button>
          <Button variant="secondary" onClick={play} disabled={viewer.hand.length === 0}>
            Play a card
          </Button>
          <Button variant="secondary" onClick={opponentPlays}>
            Sam plays
          </Button>
          <Button variant="secondary" onClick={draw} disabled={table.stock.length === 0}>
            Draw a card
          </Button>
          <Button
            variant="secondary"
            onClick={() => pickup(VIEWER)}
            disabled={table.pile.length === 0}
          >
            Pick up the pile
          </Button>
          <Button
            variant="secondary"
            onClick={() => pickup(opponent)}
            disabled={table.pile.length === 0}
          >
            Sam picks up
          </Button>
          <Button variant="secondary" onClick={burn}>
            Burn with a 10
          </Button>
          <Button variant="secondary" onClick={quartetBurn}>
            Quartet burn
          </Button>
          <Button variant="secondary" onClick={() => flip(false)} disabled={noDown}>
            Downcard: success
          </Button>
          <Button variant="secondary" onClick={downFail} disabled={noDown}>
            Downcard: failure
          </Button>
        </div>
      </div>
      <div className={styles.stage} data-scene-stage="">
        <TableScene
          seats={sceneSeats}
          viewerSeat={VIEWER}
          turnSeat={table.turn}
          stockCount={table.stock.length}
          pile={table.pile}
          requirement={requirementOf(table.pile)}
          burnedCount={table.burned}
          cue={table.cue}
          measureHearth={measure}
          viewer={<ViewerCards seat={viewer} />}
        />
      </div>
    </div>
  );
}
