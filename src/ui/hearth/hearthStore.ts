/**
 * A small store that connects the fire to the rest of the scene: whoever
 * burns the pile calls flare(), and the burn animation asks where the fire is.
 * One <Hearth /> is mounted at a time.
 */
type FlareListener = () => void;

const listeners = new Set<FlareListener>();
let firebox: HTMLElement | null = null;

export const hearth = {
  /** Flare the fire: intensity to 1.6 for 200ms, easing back over 500ms (DESIGN_STYLE.md §7). */
  flare() {
    for (const listener of listeners) listener();
  },
  /** Called by <Hearth /> for each flare. Returns an unsubscribe function. */
  onFlare(listener: FlareListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** <Hearth /> registers its firebox so burns know where to fly. */
  register(element: HTMLElement | null) {
    firebox = element;
  },
  /** The firebox's screen position, or null when no hearth is mounted. */
  targetRect(): DOMRect | null {
    return firebox?.isConnected ? firebox.getBoundingClientRect() : null;
  },
};

/** Flare the fire (a burn). Safe to call with no hearth mounted. */
export function flare() {
  hearth.flare();
}
