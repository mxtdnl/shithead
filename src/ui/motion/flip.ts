/**
 * FLIP measurement for the motion layer (DESIGN_STYLE.md §11).
 *
 * Cards carry `data-motion-key` (their card code, or e.g. "down:0:1" for a
 * face-down slot), so a card has a stable identity wherever React renders it.
 * Positions are card centres relative to the scene root, so scrolling between
 * two snapshots does not matter. Sizes are layout sizes (offsetWidth), which
 * transforms do not change.
 */

export interface CardBox {
  /** The element as last rendered. Detached once React removes it: then it becomes a ghost. */
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  /** data-zone of the nearest container: hand, up, down, pile. */
  zone: string | null;
  /** data-seat-anchor of the nearest seat. */
  seat: string | null;
}

export type Snapshot = Map<string, CardBox>;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const KEY_ATTR = 'data-motion-key';

function parseTranslate(value: string): { x: number; y: number } {
  if (!value || value === 'none') return { x: 0, y: 0 };
  const [x = '0', y = '0'] = value.split(/\s+/);
  return { x: parseFloat(x) || 0, y: parseFloat(y) || 0 };
}

function hasAnimations(el: Element): boolean {
  return typeof el.getAnimations === 'function' && el.getAnimations().length > 0;
}

/** Centre and size of an element relative to the root, ignoring motion-layer translation. */
export function boxOf(root: Element, el: Element): Box {
  const rootRect = root.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  let x = r.left + r.width / 2 - rootRect.left;
  let y = r.top + r.height / 2 - rootRect.top;
  // Cards in flight are measured where they will land.
  if (hasAnimations(el)) {
    const t = parseTranslate(getComputedStyle(el).translate);
    x -= t.x;
    y -= t.y;
  }
  const html = el as HTMLElement;
  return {
    x,
    y,
    w: html.offsetWidth || r.width,
    h: html.offsetHeight || r.height,
  };
}

/** Every keyed card in the scene, outside the motion layer. */
export function measure(root: Element): Snapshot {
  const snapshot: Snapshot = new Map();
  for (const el of root.querySelectorAll<HTMLElement>(`[${KEY_ATTR}]`)) {
    if (el.closest('[data-motion-layer]')) continue;
    const key = el.getAttribute(KEY_ATTR);
    if (!key) continue;
    snapshot.set(key, {
      el,
      ...boxOf(root, el),
      zone: el.closest<HTMLElement>('[data-zone]')?.dataset.zone ?? null,
      seat: el.closest<HTMLElement>('[data-seat-anchor]')?.dataset.seatAnchor ?? null,
    });
  }
  return snapshot;
}

/** Box of the first element matching `selector` inside the root. */
export function anchorBox(root: Element, selector: string): Box | null {
  const el = root.querySelector(selector);
  return el ? boxOf(root, el) : null;
}

/** Converts a screen rectangle to a root-relative box. */
export function screenBox(root: Element, rect: DOMRect): Box {
  const rootRect = root.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 - rootRect.left,
    y: rect.top + rect.height / 2 - rootRect.top,
    w: rect.width,
    h: rect.height,
  };
}

/**
 * Puts an element in the motion layer at a box, for animating cards that have
 * left the scene (burned, picked up by an opponent) or that never had a DOM
 * presence (cards dealt face down to an opponent).
 */
export function placeGhost(layer: HTMLElement, el: HTMLElement, box: Box): HTMLElement {
  el.removeAttribute(KEY_ATTR);
  el.removeAttribute('tabindex');
  el.setAttribute('aria-hidden', 'true');
  el.dataset.motionGhost = '';
  const s = el.style;
  s.position = 'absolute';
  s.left = `${box.x - box.w / 2}px`;
  s.top = `${box.y - box.h / 2}px`;
  s.width = `${box.w}px`;
  s.height = `${box.h}px`;
  s.right = 'auto';
  s.bottom = 'auto';
  s.margin = '0';
  // Its old transform (pile scatter, selection lift) was already in the measured box.
  s.transform = 'none';
  s.transition = 'none';
  layer.append(el);
  return el;
}

/** "dx dy" in px for the `translate` property. */
export function tr(dx: number, dy: number): string {
  return `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
}
