// npm run sim [-- --games N] [--seed S] [--max M]
// Plays bot-only games (2–5 players in turn) with seeded rngs and prints a summary.

import { parseArgs } from 'node:util';
import { runSimulation } from '../src/bots';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '10000' },
    seed: { type: 'string', default: '1' },
    max: { type: 'string', default: '2000' },
  },
});

const games = Number(values.games);
const baseSeed = Number(values.seed);
const maxMoves = Number(values.max);
if (![games, baseSeed, maxMoves].every(Number.isInteger) || games < 1 || maxMoves < 1) {
  console.error('Usage: npm run sim -- [--games N] [--seed S] [--max M]');
  process.exit(2);
}

const unfinished: number[] = [];
const started = performance.now();
const s = runSimulation({
  games,
  baseSeed,
  maxMoves,
  onGame: (g) => {
    if (!g.finished) unfinished.push(g.seed);
  },
});
const seconds = (performance.now() - started) / 1000;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const lines = [
  `Bot-only games: ${s.games} (seeds ${baseSeed}–${baseSeed + games - 1}, 2–5 players, limit ${maxMoves} moves)`,
  `Games finished: ${s.finished} / ${s.games}`,
  `Moves per game: mean ${s.meanMoves.toFixed(1)}, max ${s.maxMoves}`,
  `Burns: ${s.tenBurns + s.quartetBurns} (${s.tenBurns} tens, ${s.quartetBurns} quartets), ${s.meanBurnsPerGame.toFixed(2)} per game`,
  `First-seat win rate: ${pct(s.firstSeatWinRate)}`,
  '',
  'Players  Games  Mean moves  First-seat wins  (fair share)',
  ...Object.entries(s.byPlayers).map(([n, b]) =>
    [
      n.padStart(7),
      String(b.games).padStart(6),
      b.meanMoves.toFixed(1).padStart(11),
      pct(b.firstSeatWinRate).padStart(16),
      `  (${pct(1 / Number(n))})`,
    ].join(' '),
  ),
  '',
  `Took ${seconds.toFixed(1)} s`,
];
console.log(lines.join('\n'));

if (unfinished.length > 0) {
  console.error(`Unfinished games (seeds): ${unfinished.slice(0, 50).join(', ')}`);
  process.exit(1);
}
