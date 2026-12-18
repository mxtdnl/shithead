// Bot strategy (Session 7). May import only src/engine (BUILD_PLAN.md §3.1).
export {
  BURN_PILE_SIZE,
  botLegalMoves,
  botView,
  chooseMove,
  chooseRearrange,
  preferredMove,
  RANDOM_MOVE_CHANCE,
  type BotView,
  type SeatCounts,
} from './simpleBot';
export {
  playBotGame,
  playersFor,
  runSimulation,
  summarise,
  type SimGame,
  type SimOptions,
  type SimSummary,
} from './simulate';
