// Bot-only games for the unit suite and `npm run sim`. Pure apart from the injected seeds.

import { applyMove, createGame, createRng, SEAT_IDS, type GameState, type SeatId } from '../engine';
import { botView, chooseMove, chooseRearrange } from './simpleBot';

export interface SimGame {
  players: number;
  seed: number;
  /** True when the game reached a winner within `maxMoves`. */
  finished: boolean;
  /** Moves applied in the play phase. */
  moves: number;
  tenBurns: number;
  quartetBurns: number;
  firstSeat: SeatId;
  winner: SeatId | null;
}

export interface SimOptions {
  players: number;
  seed: number;
  maxMoves: number;
  /** Called with every state, the dealt one included (for invariant checks). */
  onState?: (state: GameState) => void;
}

/** Plays one game where every seat is a bot. The deal and the bots use separate seeded rngs. */
export function playBotGame({ players, seed, maxMoves, onState }: SimOptions): SimGame {
  const dealRng = createRng(seed);
  const botRng = createRng(seed ^ 0x5eed);
  const order = SEAT_IDS.slice(0, players);
  let state = createGame({
    order,
    firstSeat: order[Math.floor(dealRng.next() * players)] as SeatId,
    rng: dealRng,
    botSeats: order,
    botRearrange: chooseRearrange,
  });
  onState?.(state);
  const game: SimGame = {
    players,
    seed,
    finished: false,
    moves: 0,
    tenBurns: 0,
    quartetBurns: 0,
    firstSeat: state.firstSeat,
    winner: null,
  };
  while (state.phase === 'play' && game.moves < maxMoves) {
    const move = chooseMove(botView(state, state.turn), botRng);
    if (!move) throw new Error(`Bot ${state.turn} found no move (seed ${seed}).`);
    const result = applyMove(state, move);
    if (!result.ok) {
      throw new Error(
        `Bot move refused (seed ${seed}): ${JSON.stringify(move)} ${result.error.code}`,
      );
    }
    state = result.value;
    game.moves++;
    if (state.last?.type === 'play' && state.last.burned === 'ten') game.tenBurns++;
    if (state.last?.type === 'play' && state.last.burned === 'quartet') game.quartetBurns++;
    onState?.(state);
  }
  game.finished = state.phase === 'finished';
  game.winner = state.winner;
  return game;
}

export interface SimSummary {
  games: number;
  finished: number;
  meanMoves: number;
  maxMoves: number;
  tenBurns: number;
  quartetBurns: number;
  meanBurnsPerGame: number;
  /** Share of finished games won by the seat that went first. */
  firstSeatWinRate: number;
  /** The same, per table size. */
  byPlayers: Record<number, { games: number; firstSeatWinRate: number; meanMoves: number }>;
}

/** The seat count for game `i` of a run: 2, 3, 4, 5, 2, … */
export const playersFor = (i: number) => 2 + (i % 4);

/** Plays `games` bot-only games (2–5 players in turn) from seeds base+0 … base+games-1. */
export function runSimulation(opts: {
  games: number;
  baseSeed?: number;
  maxMoves?: number;
  onGame?: (game: SimGame) => void;
  onState?: (state: GameState) => void;
}): SimSummary {
  const { games, baseSeed = 1, maxMoves = 2000, onGame, onState } = opts;
  const all: SimGame[] = [];
  for (let i = 0; i < games; i++) {
    const game = playBotGame({ players: playersFor(i), seed: baseSeed + i, maxMoves, onState });
    onGame?.(game);
    all.push(game);
  }
  return summarise(all);
}

export function summarise(all: readonly SimGame[]): SimSummary {
  const done = all.filter((g) => g.finished);
  const mean = (xs: readonly number[]) =>
    xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
  const firstWins = (gs: readonly SimGame[]) =>
    gs.length === 0 ? 0 : gs.filter((g) => g.winner === g.firstSeat).length / gs.length;
  const tenBurns = all.reduce((n, g) => n + g.tenBurns, 0);
  const quartetBurns = all.reduce((n, g) => n + g.quartetBurns, 0);
  const byPlayers: SimSummary['byPlayers'] = {};
  for (const n of [...new Set(all.map((g) => g.players))].sort()) {
    const gs = done.filter((g) => g.players === n);
    byPlayers[n] = {
      games: all.filter((g) => g.players === n).length,
      firstSeatWinRate: firstWins(gs),
      meanMoves: mean(gs.map((g) => g.moves)),
    };
  }
  return {
    games: all.length,
    finished: done.length,
    meanMoves: mean(done.map((g) => g.moves)),
    maxMoves: Math.max(0, ...all.map((g) => g.moves)),
    tenBurns,
    quartetBurns,
    meanBurnsPerGame: all.length === 0 ? 0 : (tenBurns + quartetBurns) / all.length,
    firstSeatWinRate: firstWins(done),
    byPlayers,
  };
}
