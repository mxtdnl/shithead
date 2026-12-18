// Wires a driver to the stores.

import type { GameDriver } from '../drivers';
import { useGameView } from './gameView';
import { useSelection } from './selection';

/**
 * Feeds every snapshot from `driver` into the game view, and clears the
 * selection whenever the state or the viewer's seat changes.
 * Returns a function that disconnects (and resets both stores).
 */
export function connectDriver(driver: GameDriver): () => void {
  let lastKey: string | null = null;
  const unsubscribe = driver.subscribe((snapshot) => {
    const key = `${snapshot.state.version}:${snapshot.viewerSeat}`;
    if (key !== lastKey) useSelection.getState().clear();
    lastKey = key;
    useGameView.getState().setSnapshot(snapshot);
  });
  return () => {
    unsubscribe();
    useSelection.getState().clear();
    useGameView.getState().reset();
  };
}
