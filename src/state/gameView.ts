// The game as the viewer sees it, with what they may do next (derived from the engine).

import { create } from 'zustand';
import {
  currentSource,
  legalMoves,
  pileRequirement,
  type GameState,
  type Move,
  type PileRequirement,
  type SeatId,
  type Source,
} from '../engine';
import type { DriverSnapshot, SeatMeta } from '../drivers';

export interface GameView {
  state: GameState;
  seats: Readonly<Partial<Record<SeatId, SeatMeta>>>;
  viewerSeat: SeatId;
  /** Every move the viewer may make now (engine.legalMoves). */
  legalMoves: Move[];
  /** Where the viewer plays from; 'none' outside the play phase. */
  source: Source;
  requirement: PileRequirement;
  /** True in the play phase when it is the viewer's turn. */
  isViewerTurn: boolean;
}

/** Derives the view from a driver snapshot. Pure. */
export function deriveView(snapshot: DriverSnapshot): GameView {
  const { state, seats, viewerSeat } = snapshot;
  return {
    state,
    seats,
    viewerSeat,
    legalMoves: legalMoves(state, viewerSeat),
    source: state.phase === 'play' ? currentSource(state, viewerSeat) : 'none',
    requirement: pileRequirement(state.pile),
    isViewerTurn: state.phase === 'play' && state.turn === viewerSeat,
  };
}

interface GameViewStore {
  view: GameView | null;
  setSnapshot: (snapshot: DriverSnapshot) => void;
  reset: () => void;
}

export const useGameView = create<GameViewStore>((set) => ({
  view: null,
  setSnapshot: (snapshot) => set({ view: deriveView(snapshot) }),
  reset: () => set({ view: null }),
}));
