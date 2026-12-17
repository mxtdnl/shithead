import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { emptyRunning, playCue, stopAll, type MotionCue } from './choreography';
import { measure, type Snapshot } from './flip';
import { readMotionTokens } from './motionTokens';
import { prefersReducedMotion } from './useReducedMotion';

/**
 * Animates the cards inside `rootRef` whenever a new cue arrives with the
 * state it describes (DESIGN_STYLE.md §11). State is applied at once; the
 * animation is presentational and never blocks input: a newer cue finishes
 * the old one instantly.
 */
export function useCardMotion(
  rootRef: RefObject<HTMLElement | null>,
  layerRef: RefObject<HTMLElement | null>,
  cue: MotionCue | null | undefined,
) {
  const snapshot = useRef<Snapshot | null>(null);
  const lastCue = useRef<number | null>(null);
  const running = useRef(emptyRunning());

  // After every commit: measure, and animate if the cue is new.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const layer = layerRef.current;
    if (!root || !layer) return;
    const isNew = cue != null && cue.id !== lastCue.current;
    if (isNew) stopAll(running.current);
    const after = measure(root);
    const before = snapshot.current;
    if (isNew && before && typeof root.animate === 'function') {
      running.current = playCue(
        root,
        layer,
        cue,
        before,
        after,
        readMotionTokens(),
        prefersReducedMotion(),
      );
    }
    if (cue) lastCue.current = cue.id;
    snapshot.current = after;
  });

  // Keep the snapshot true when the layout changes size.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(() => {
      snapshot.current = measure(root);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    const current = running;
    return () => stopAll(current.current);
  }, []);
}
