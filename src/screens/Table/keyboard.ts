// Keyboard controls at the table (DESIGN_STYLE.md §14).

export type KeyAction =
  | { type: 'move'; delta: -1 | 1 }
  | { type: 'first' }
  | { type: 'last' }
  /** Space: select or deselect the focused card (play a downcard). */
  | { type: 'toggle' }
  /** Enter: play the selection (play a downcard). */
  | { type: 'play' }
  /** P: pick up the pile. */
  | { type: 'pickup' }
  /** R: read the pile status aloud. */
  | { type: 'readPile' };

export interface KeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** What a key press does among the viewer's cards; null when the key is not ours. */
export function keyAction(e: KeyInput): KeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case 'ArrowLeft':
      return { type: 'move', delta: -1 };
    case 'ArrowRight':
      return { type: 'move', delta: 1 };
    case 'Home':
      return { type: 'first' };
    case 'End':
      return { type: 'last' };
    case ' ':
    case 'Spacebar':
      return { type: 'toggle' };
    case 'Enter':
      return { type: 'play' };
    case 'p':
    case 'P':
      return { type: 'pickup' };
    case 'r':
    case 'R':
      return { type: 'readPile' };
    default:
      return null;
  }
}

/** The index focus moves to within a row of `count` cards. */
export function nextIndex(action: KeyAction, index: number, count: number): number {
  if (count <= 0) return 0;
  switch (action.type) {
    case 'move':
      return Math.min(count - 1, Math.max(0, index + action.delta));
    case 'first':
      return 0;
    case 'last':
      return count - 1;
    default:
      return Math.min(count - 1, Math.max(0, index));
  }
}
