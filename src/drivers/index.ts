// GameDriver implementations: LocalDriver (Session 6), BotRunner (Session 7).
export type {
  DriverErrorCode,
  DriverListener,
  DriverSnapshot,
  GameDriver,
  SeatController,
  SeatKind,
  SeatMeta,
  SeatPresence,
  SubmitOptions,
  SubmitResult,
} from './GameDriver';
export { LocalDriver, type LocalDriverOptions, type LocalSeat } from './LocalDriver';
export { BotRunner, botSeatToAct, isBotControlled, type BotRunnerOptions } from './BotRunner';
// FirebaseDriver is imported from './FirebaseDriver' directly, never re-exported here:
// LocalDriver users (Practice) must not pull the Firebase SDK into their bundle.
