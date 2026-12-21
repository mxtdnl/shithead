import type { Card } from '../../engine';
import { flare, hearth } from '../hearth/hearthStore';
import {
  anchorBox,
  placeGhost,
  screenBox,
  tr,
  type Box,
  type CardBox,
  type Snapshot,
} from './flip';
import type { MotionTokens } from './motionTokens';

/**
 * What just happened at the table, so the motion layer knows how to move the
 * cards from where they were to where they are now (DESIGN_STYLE.md §11).
 * Give each cue a new `id`; the scene animates once per id.
 */
export type MotionCue = { id: number } & (
  | {
      kind: 'deal';
      /** Seats in the order they are dealt to (clockwise from the dealer's left). */
      order: readonly number[];
      /** Cards per seat: three down, three up, then the hand. Default 9. */
      perSeat?: number;
    }
  | { kind: 'play'; seat: number }
  | { kind: 'draw'; seat: number; count: number }
  | { kind: 'pickup'; seat: number }
  | { kind: 'burn'; seat: number; quartet?: boolean }
  | { kind: 'flip'; seat: number; slot: number; card: Card; failed: boolean }
);

export interface Running {
  animations: Animation[];
  timers: number[];
  ghosts: HTMLElement[];
}

export function emptyRunning(): Running {
  return { animations: [], timers: [], ghosts: [] };
}

/** Stops everything in flight: cards jump to where they belong, ghosts vanish. */
export function stopAll(running: Running) {
  for (const a of running.animations) a.cancel();
  for (const t of running.timers) window.clearTimeout(t);
  for (const g of running.ghosts) g.remove();
  running.animations.length = 0;
  running.timers.length = 0;
  running.ghosts.length = 0;
}

interface Context {
  root: HTMLElement;
  layer: HTMLElement;
  cue: MotionCue;
  before: Snapshot;
  after: Snapshot;
  t: MotionTokens;
  reduced: boolean;
  running: Running;
}

const DEAL_ZONES = ['down', 'down', 'down', 'up', 'up', 'up', 'hand', 'hand', 'hand'] as const;

function animate(
  ctx: Context,
  el: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation {
  const a = el.animate(keyframes, { fill: 'backwards', ...options });
  ctx.running.animations.push(a);
  return a;
}

/**
 * Puts a card that has left into the motion layer. Usually React has already detached its
 * element; but React may also have reused that DOM node for another card in the same place
 * (an upcard played, the downcard beneath now a button). A connected node still belongs to
 * the scene, so the ghost is a copy of it.
 */
function ghost(ctx: Context, el: HTMLElement, box: Box): HTMLElement {
  const node = el.isConnected ? (el.cloneNode(true) as HTMLElement) : el;
  // A ghost is only a picture of the card: never a focus stop (the layer is also inert).
  for (const f of [node, ...node.querySelectorAll<HTMLElement>('button, [tabindex]')]) {
    if (f.matches('button, [tabindex]')) f.setAttribute('tabindex', '-1');
  }
  const g = placeGhost(ctx.layer, node, box);
  ctx.running.ghosts.push(g);
  return g;
}

/** Removes a ghost once its last animation ends. */
function removeAfter(g: HTMLElement, a: Animation) {
  a.finished.then(
    () => g.remove(),
    () => g.remove(),
  );
}

function later(ctx: Context, ms: number, fn: () => void) {
  ctx.running.timers.push(window.setTimeout(fn, ms));
}

function seatBox(ctx: Context, seat: number, zone?: string): Box | null {
  const base = `[data-seat-anchor="${seat}"]`;
  return (
    (zone ? anchorBox(ctx.root, `${base} [data-zone="${zone}"]`) : null) ??
    anchorBox(ctx.root, base)
  );
}

function stockBox(ctx: Context): Box | null {
  return anchorBox(ctx.root, '[data-motion-anchor="stock"]');
}

function pileBox(ctx: Context): Box | null {
  return anchorBox(ctx.root, '[data-motion-anchor="pile"]');
}

function hearthBox(ctx: Context): Box | null {
  const rect = hearth.targetRect();
  return rect ? screenBox(ctx.root, rect) : null;
}

/** The offset and scale that put a card of box `to` where `from` is. */
function delta(from: Box, to: Box) {
  return { dx: from.x - to.x, dy: from.y - to.y, s: to.w ? from.w / to.w : 1 };
}

function fadeIn(ctx: Context, el: HTMLElement, delay = 0) {
  const end = getComputedStyle(el).opacity || '1';
  animate(ctx, el, [{ opacity: 0 }, { opacity: end }], {
    duration: ctx.t.base,
    delay,
    easing: ctx.t.easeOut,
  });
}

function fadeOutGhost(ctx: Context, box: CardBox, delay = 0) {
  const g = ghost(ctx, box.el, box);
  const a = animate(ctx, g, [{ opacity: getComputedStyle(g).opacity || '1' }, { opacity: 0 }], {
    duration: ctx.t.base,
    delay,
    easing: ctx.t.easeOut,
    fill: 'both',
  });
  removeAfter(g, a);
}

/** Slides (or arcs) an element from `from` to where it now is. */
function moveFrom(
  ctx: Context,
  el: HTMLElement,
  from: Box,
  to: Box,
  opts: { duration: number; easing: string; delay?: number; arc?: boolean },
) {
  if (ctx.reduced) {
    fadeIn(ctx, el, opts.delay);
    return;
  }
  const { dx, dy, s } = delta(from, to);
  const frames: Keyframe[] = [{ translate: tr(dx, dy), scale: `${s}` }];
  if (opts.arc) {
    frames.push({ translate: tr(dx / 2, dy / 2 - ctx.t.arcLift), scale: `${(s + 1) / 2}` });
  }
  frames.push({ translate: tr(0, 0), scale: '1' });
  animate(ctx, el, frames, {
    duration: opts.duration,
    delay: opts.delay ?? 0,
    easing: opts.easing,
  });
}

/** Flies a ghost from its box to a target box, shrinking into it and fading at the end. */
function flyGhost(
  ctx: Context,
  g: HTMLElement,
  from: Box,
  to: Box,
  opts: { duration: number; easing: string; delay?: number; arc?: boolean; endScale?: number },
): Animation {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const end = opts.endScale ?? (from.w ? Math.min(1, to.w / from.w) : 1);
  const frames: Keyframe[] = [{ translate: tr(0, 0), scale: '1', opacity: 1 }];
  if (opts.arc) {
    frames.push({
      translate: tr(dx / 2, dy / 2 - ctx.t.arcLift),
      scale: `${(1 + end) / 2}`,
      opacity: 1,
    });
  } else {
    frames.push({ translate: tr(dx * 0.85, dy * 0.85), scale: `${end}`, opacity: 1, offset: 0.85 });
  }
  frames.push({ translate: tr(dx, dy), scale: `${end}`, opacity: 0 });
  const a = animate(ctx, g, frames, {
    duration: opts.duration,
    delay: opts.delay ?? 0,
    easing: opts.easing,
    fill: 'both',
  });
  removeAfter(g, a);
  return a;
}

/** A face-down card leaving the stock for a seat whose cards are hidden. */
function backToSeat(ctx: Context, seat: number, zone: string, delay: number, duration: number) {
  const top = ctx.root.querySelector<HTMLElement>('[data-stock-top]');
  const from = stockBox(ctx);
  const to = seatBox(ctx, seat, zone);
  if (!top || !from || !to || ctx.reduced) return;
  const g = ghost(ctx, top.cloneNode(true) as HTMLElement, from);
  g.style.opacity = '0';
  // Visible only while in flight.
  const a = animate(
    ctx,
    g,
    [
      { translate: tr(0, 0), scale: '1', opacity: 1 },
      {
        translate: tr((to.x - from.x) * 0.85, (to.y - from.y) * 0.85),
        scale: '0.6',
        opacity: 1,
        offset: 0.85,
      },
      { translate: tr(to.x - from.x, to.y - from.y), scale: '0.5', opacity: 0 },
    ],
    { duration, delay, easing: ctx.t.easeOut, fill: 'none' },
  );
  removeAfter(g, a);
}

type Origin = 'stock' | 'pile' | 'seat';

function originFor(cue: MotionCue, zone: string | null): Origin {
  if (zone === 'pile') return 'seat';
  if (cue.kind === 'pickup' || (cue.kind === 'flip' && cue.failed)) return 'pile';
  return 'stock';
}

function originBox(ctx: Context, origin: Origin): Box | null {
  if (origin === 'stock') return stockBox(ctx);
  if (origin === 'pile') return pileBox(ctx);
  return 'seat' in ctx.cue ? seatBox(ctx, ctx.cue.seat) : null;
}

/** Timing for cards moving because of this cue. */
function moveTiming(ctx: Context): { duration: number; easing: string; arc: boolean } {
  const { t, cue } = ctx;
  switch (cue.kind) {
    case 'play':
    case 'burn':
    case 'flip':
      return { duration: t.slow, easing: t.easeSettle, arc: true };
    case 'pickup':
      return { duration: t.slow, easing: t.easeInOut, arc: false };
    default:
      return { duration: t.base, easing: t.easeOut, arc: false };
  }
}

/* ── Deal ─────────────────────────────────────────── */

function playDeal(ctx: Context, cue: Extract<MotionCue, { kind: 'deal' }>) {
  const per = cue.perSeat ?? DEAL_ZONES.length;
  const used = new Set<string>();
  const stock = stockBox(ctx);
  let i = 0;
  for (let round = 0; round < per; round++) {
    const zone = DEAL_ZONES[round] ?? 'hand';
    for (const seat of cue.order) {
      const delay = i++ * ctx.t.stagger;
      const candidate = [...ctx.after.entries()].find(
        ([key, box]) =>
          !used.has(key) && !ctx.before.has(key) && box.seat === String(seat) && box.zone === zone,
      );
      if (candidate) {
        const [key, box] = candidate;
        used.add(key);
        if (stock && !ctx.reduced) {
          moveFrom(ctx, box.el, stock, box, {
            duration: ctx.t.base,
            easing: ctx.t.easeOut,
            delay,
          });
        } else fadeIn(ctx, box.el, delay);
      } else {
        backToSeat(ctx, seat, zone, delay, ctx.t.base);
      }
    }
  }
  // Anything else that appeared fades in.
  for (const [key, box] of ctx.after) {
    if (!ctx.before.has(key) && !used.has(key)) fadeIn(ctx, box.el);
  }
}

/* ── Burn ─────────────────────────────────────────── */

function playBurn(ctx: Context, gone: CardBox[]) {
  const { t } = ctx;
  if (ctx.reduced) {
    for (const box of gone) fadeOutGhost(ctx, box);
    flare();
    return;
  }
  const pile = pileBox(ctx);
  const fire = hearthBox(ctx);
  const played = gone.filter((b) => b.zone !== 'pile');
  const hold = played.length > 0 && pile ? t.slow + t.instant : 0;

  if (!pile || !fire) {
    for (const box of gone) fadeOutGhost(ctx, box);
    later(ctx, hold, flare);
    return;
  }

  // Played cards land on the pile first.
  const ghosts = new Map<CardBox, HTMLElement>();
  for (const box of played) {
    const g = ghost(ctx, box.el, box);
    ghosts.set(box, g);
    const dx = pile.x - box.x;
    const dy = pile.y - box.y;
    const s = box.w ? pile.w / box.w : 1;
    animate(
      ctx,
      g,
      [
        { translate: tr(0, 0), scale: '1' },
        { translate: tr(dx / 2, dy / 2 - t.arcLift), scale: `${(1 + s) / 2}` },
        { translate: tr(dx, dy), scale: `${s}` },
      ],
      { duration: t.slow, easing: t.easeSettle, fill: 'forwards' },
    );
  }

  // Then the whole pile is tossed up into the fire, shrinking and fading.
  gone.forEach((box, i) => {
    const g = ghosts.get(box) ?? ghost(ctx, box.el, box);
    const isPlayed = played.includes(box);
    const sx = isPlayed ? pile.x - box.x : 0;
    const sy = isPlayed ? pile.y - box.y : 0;
    const ss = isPlayed && box.w ? pile.w / box.w : 1;
    const dx = fire.x - box.x;
    const dy = fire.y - box.y;
    const swing = (i % 2 === 0 ? -1 : 1) * t.arcLift * 0.5;
    const a = animate(
      ctx,
      g,
      [
        { translate: tr(sx, sy), scale: `${ss}`, opacity: 1 },
        {
          translate: tr((sx + dx) / 2 + swing, Math.min(sy, dy) - t.arcLift),
          scale: `${ss * 0.6}`,
          opacity: 1,
          offset: 0.55,
        },
        { translate: tr(dx, dy), scale: '0.2', opacity: 0 },
      ],
      {
        duration: t.burn,
        delay: hold + Math.min(i, 6) * t.stagger,
        easing: t.easeToss,
        fill: 'forwards',
      },
    );
    removeAfter(g, a);
  });
  later(ctx, hold + t.burn * 0.8, flare);
}

/* ── Downcard flip ────────────────────────────────── */

function playFlip(ctx: Context, cue: Extract<MotionCue, { kind: 'flip' }>, gone: CardBox[]) {
  const { t } = ctx;
  const downKey = `down:${cue.seat}:${cue.slot}`;
  const down = ctx.before.get(downKey);
  const face = ctx.after.get(cue.card);
  const pile = pileBox(ctx);
  const half = t.slow / 2;

  for (const box of gone) {
    if (box !== down) fadeOutGhost(ctx, box);
  }

  if (ctx.reduced || !pile || !face) {
    if (down) fadeOutGhost(ctx, down);
    if (face) fadeIn(ctx, face.el);
    for (const [key, box] of ctx.after) {
      if (key !== cue.card && ctx.before.get(key)?.zone === 'pile' && cue.failed)
        fadeIn(ctx, box.el);
    }
    return;
  }

  // 1. The face-down card slides to the pile, then turns edge-on.
  let turnAt = 0;
  if (down) {
    const g = ghost(ctx, down.el, down);
    const dx = pile.x - down.x;
    const dy = pile.y - down.y;
    const s = down.w ? face.w / down.w : 1;
    animate(
      ctx,
      g,
      [
        { translate: tr(0, 0), scale: '1', rotate: 'y 0deg' },
        { translate: tr(dx, dy), scale: `${s}`, rotate: 'y 0deg', offset: 0.67 },
        { translate: tr(dx, dy), scale: `${s}`, rotate: 'y 90deg' },
      ],
      { duration: t.slow + half, easing: t.easeOut, fill: 'forwards' },
    );
    later(ctx, t.slow + half, () => g.remove());
    turnAt = t.slow + half;
  }

  // 2. The face turns in at the pile.
  if (!cue.failed) {
    animate(ctx, face.el, [{ rotate: 'y -90deg' }, { rotate: 'y 0deg' }], {
      duration: half,
      delay: turnAt,
      easing: t.easeOut,
    });
    return;
  }

  // Failure: the face turns in at the pile, shakes (±4px, 3 cycles), then the pile is picked up.
  const p = delta(pile, face);
  const shake = t.slow;
  const total = half + shake + t.slow;
  const a = half / total;
  const b = (half + shake) / total;
  const frames: Keyframe[] = [
    { translate: tr(p.dx, p.dy), scale: `${p.s}`, rotate: 'y -90deg', offset: 0 },
    { translate: tr(p.dx, p.dy), scale: `${p.s}`, rotate: 'y 0deg', offset: a },
  ];
  for (let i = 0; i < 6; i++) {
    const x = p.dx + (i % 2 === 0 ? t.shake : -t.shake);
    frames.push({
      translate: tr(x, p.dy),
      scale: `${p.s}`,
      rotate: 'y 0deg',
      offset: a + ((b - a) * (i + 1)) / 7,
    });
  }
  frames.push({
    translate: tr(p.dx, p.dy),
    scale: `${p.s}`,
    rotate: 'y 0deg',
    offset: b,
    easing: t.easeInOut,
  });
  frames.push({ translate: tr(0, 0), scale: '1', rotate: 'y 0deg', offset: 1 });
  animate(ctx, face.el, frames, { duration: total, delay: turnAt, easing: 'linear' });

  // The rest of the pile follows the failed card to the hand.
  const sweepAt = turnAt + half + shake;
  for (const [key, box] of ctx.after) {
    const prev = ctx.before.get(key);
    if (key === cue.card || !prev || prev.zone !== 'pile') continue;
    const d = delta(prev, box);
    animate(
      ctx,
      box.el,
      [
        { translate: tr(d.dx, d.dy), scale: `${d.s}` },
        { translate: tr(0, 0), scale: '1' },
      ],
      { duration: t.slow, delay: sweepAt, easing: t.easeInOut },
    );
  }
}

/* ── Everything else ──────────────────────────────── */

/**
 * Animates the change from `before` to `after` for one cue. Cards that stayed
 * are FLIPped from their old place; cards that appeared come from the stock,
 * the pile or a seat; cards that left become ghosts in the motion layer.
 * Nothing here touches game state, and every animated element stays clickable.
 */
export function playCue(
  root: HTMLElement,
  layer: HTMLElement,
  cue: MotionCue,
  before: Snapshot,
  after: Snapshot,
  t: MotionTokens,
  reduced: boolean,
): Running {
  const running = emptyRunning();
  const ctx: Context = { root, layer, cue, before, after, t, reduced, running };

  if (cue.kind === 'deal') {
    playDeal(ctx, cue);
    return running;
  }

  const gone = [...before.entries()].filter(([key]) => !after.has(key)).map(([, box]) => box);

  if (cue.kind === 'flip') {
    playFlip(ctx, cue, gone);
    return running;
  }

  const timing = moveTiming(ctx);
  const newcomers: CardBox[] = [];
  for (const [key, box] of after) {
    const prev = before.get(key);
    if (!prev) {
      newcomers.push(box);
      continue;
    }
    const moved = Math.abs(prev.x - box.x) > 0.5 || Math.abs(prev.y - box.y) > 0.5;
    if (!moved) continue;
    // Cards re-fanning in the hand slide; cards changing zone use the cue's motion.
    const sameZone = prev.zone === box.zone;
    moveFrom(ctx, box.el, prev, box, sameZone ? { duration: t.base, easing: t.easeOut } : timing);
  }

  // Cards that appeared: drawn from the stock, swept from the pile, or played from a hidden hand.
  const drawDelay = cue.kind === 'burn' ? t.slow + t.burn : cue.kind === 'play' ? t.slow : 0;
  newcomers.forEach((box, i) => {
    const origin = originFor(cue, box.zone);
    const from = originBox(ctx, origin);
    if (!from) {
      fadeIn(ctx, box.el);
      return;
    }
    if (origin === 'stock') {
      moveFrom(ctx, box.el, from, box, {
        duration: t.base,
        easing: t.easeOut,
        delay: drawDelay + i * t.stagger,
      });
    } else moveFrom(ctx, box.el, from, box, timing);
  });

  // Hidden cards drawn by an opponent.
  if (cue.kind === 'draw' && !newcomers.some((b) => b.seat === String(cue.seat))) {
    for (let i = 0; i < cue.count; i++) backToSeat(ctx, cue.seat, 'hand', i * t.stagger, t.base);
  }

  if (cue.kind === 'burn') {
    playBurn(ctx, gone);
  } else if (cue.kind === 'pickup') {
    const seat = seatBox(ctx, cue.seat);
    for (const box of gone) {
      if (!seat || reduced) {
        fadeOutGhost(ctx, box);
        continue;
      }
      const g = ghost(ctx, box.el, box);
      flyGhost(ctx, g, box, seat, {
        duration: t.slow,
        easing: t.easeInOut,
        endScale: 0.5,
      });
    }
  } else {
    for (const box of gone) fadeOutGhost(ctx, box);
  }
  return running;
}
