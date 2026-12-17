/**
 * The fire simulation and renderer behind <Hearth /> (DESIGN_STYLE.md §7).
 * Plain canvas 2D: flame particles drawn from a pre-rendered radial-gradient
 * sprite with additive blending, two logs with glowing cracks, and embers.
 */

export interface FireColours {
  flameCore: string;
  flameMid: string;
  flameEdge: string;
  spark: string;
  log: string;
  crack: string;
}

export interface FireTiming {
  /** ms the flare holds at its peak. */
  flareHold: number;
  /** ms the flare takes to ease back to idle. */
  flareFade: number;
}

/** --fire-intensity at the peak of a flare. */
export const FLARE_PEAK = 1.6;
/** Flame particles at idle (40–60); doubled at the peak of a flare. */
export const FLAME_COUNT = 50;
/** Embers at idle (4–8); doubled at the peak of a flare. */
export const EMBER_COUNT = 6;
/** Flicker amplitude either side of the base intensity. */
export const FLICKER = 0.06;

interface Particle {
  x: number;
  y: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  phase: number;
  freq: number;
}

const SPRITE_SIZE = 64;

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

function smoothstep(t: number) {
  return t * t * (3 - 2 * t);
}

/** How far into a flare we are: 1 at the peak, 0 at idle. */
export function flareAmount(sinceFlare: number, timing: FireTiming): number {
  if (sinceFlare < 0) return 0;
  if (sinceFlare <= timing.flareHold) return 1;
  const t = (sinceFlare - timing.flareHold) / Math.max(1, timing.flareFade);
  return t >= 1 ? 0 : 1 - easeOutCubic(t);
}

/** Smoothed value noise in [-FLICKER, FLICKER], with a new target every 2–4 s. */
export class Flicker {
  private from = 0;
  private to = 0;
  private start = 0;
  private duration = 3000;

  constructor(private readonly random: () => number = Math.random) {}

  value(now: number): number {
    let t = (now - this.start) / this.duration;
    if (t >= 1 || t < 0) {
      this.from = t < 0 ? 0 : this.to;
      this.to = (this.random() * 2 - 1) * FLICKER;
      this.start = now;
      this.duration = 2000 + this.random() * 2000;
      t = 0;
    }
    return this.from + (this.to - this.from) * smoothstep(t);
  }
}

export class Fire {
  private flames: Particle[] = [];
  private embers: Particle[] = [];
  private sprite: HTMLCanvasElement | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private last = -1;
  private flareAt = -Infinity;
  private readonly flicker: Flicker;

  constructor(
    private readonly colours: FireColours,
    private readonly timing: FireTiming,
    private readonly random: () => number = Math.random,
  ) {
    this.flicker = new Flicker(random);
  }

  /** Size in CSS pixels; the canvas backing store is `dpr` times larger. */
  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
  }

  flare(now: number) {
    this.flareAt = now;
  }

  /** --fire-intensity at `now`: base (1, up to 1.6 in a flare) plus smoothed flicker. */
  intensity(now: number): number {
    const f = flareAmount(now - this.flareAt, this.timing);
    return 1 + (FLARE_PEAK - 1) * f + this.flicker.value(now);
  }

  /** Advances the simulation to `now`, draws a frame and returns the intensity. */
  frame(ctx: CanvasRenderingContext2D, now: number): number {
    const dt = this.last < 0 ? 0 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const flare = flareAmount(now - this.flareAt, this.timing);
    const intensity = this.intensity(now);
    this.step(dt, flare);
    this.draw(ctx, intensity, flare);
    return intensity;
  }

  private get bedY() {
    return this.height * 0.84;
  }

  private spawnFlame(seedAge: boolean): Particle {
    const r = this.random;
    const life = 0.6 + r() * 0.6;
    return {
      x: this.width / 2 + (r() + r() - 1) * this.width * 0.26,
      y: this.bedY + r() * this.height * 0.06,
      vy: -this.height * (0.55 + r() * 0.35),
      age: seedAge ? r() * life : 0,
      life,
      size: this.height * (0.14 + r() * 0.1),
      phase: r() * Math.PI * 2,
      freq: 3 + r() * 3,
    };
  }

  private spawnEmber(seedAge: boolean): Particle {
    const r = this.random;
    const life = 1.5 + r() * 1.5;
    return {
      x: this.width / 2 + (r() * 2 - 1) * this.width * 0.22,
      y: this.bedY,
      vy: -this.height * (0.22 + r() * 0.25),
      age: seedAge ? r() * life : 0,
      life,
      size: 1 + r() * 0.8,
      phase: r() * Math.PI * 2,
      freq: 1.5 + r() * 2,
    };
  }

  private step(dt: number, flare: number) {
    const seed = this.flames.length === 0;
    const advance = (list: Particle[]) => {
      let alive = 0;
      for (const p of list) {
        p.age += dt;
        if (p.age >= p.life) continue;
        p.y += p.vy * dt;
        list[alive++] = p;
      }
      list.length = alive;
    };
    advance(this.flames);
    advance(this.embers);
    const flames = Math.round(FLAME_COUNT * (1 + flare));
    const embers = Math.round(EMBER_COUNT * (1 + flare));
    while (this.flames.length < flames) this.flames.push(this.spawnFlame(seed));
    while (this.embers.length < embers) this.embers.push(this.spawnEmber(seed));
  }

  private makeSprite(ctx: CanvasRenderingContext2D): HTMLCanvasElement | null {
    const canvas = ctx.canvas.ownerDocument.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const s = canvas.getContext('2d');
    if (!s) return null;
    const half = SPRITE_SIZE / 2;
    const g = s.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, this.colours.flameCore);
    g.addColorStop(0.35, this.colours.flameMid);
    g.addColorStop(0.7, withAlpha(s, this.colours.flameEdge, 0.45));
    g.addColorStop(1, withAlpha(s, this.colours.flameEdge, 0));
    s.fillStyle = g;
    s.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return canvas;
  }

  private draw(ctx: CanvasRenderingContext2D, intensity: number, flare: number) {
    const { width: w, height: h, dpr } = this;
    this.sprite ??= this.makeSprite(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    if (w === 0 || h === 0) return;

    const sprite = this.sprite;
    const glow = Math.min(1, 0.35 * intensity);

    // Glow of the log bed.
    ctx.globalCompositeOperation = 'lighter';
    if (sprite) {
      ctx.globalAlpha = glow;
      ctx.drawImage(sprite, w * 0.12, this.bedY - h * 0.25, w * 0.76, h * 0.5);
    }

    // Logs: two oak rounded rectangles.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.colours.log;
    const logH = h * 0.11;
    const logW = w * 0.34;
    this.log(ctx, w * 0.5 - logW * 0.95, this.bedY + logH * 0.15, logW, logH, -0.06);
    this.log(ctx, w * 0.5 - logW * 0.05, this.bedY + logH * 0.1, logW, logH, 0.07);

    // Glowing cracks in the logs.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = this.colours.crack;
    ctx.lineWidth = Math.max(1, logH * 0.12);
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, 0.55 + 0.4 * (intensity - 0.94) * 4);
    ctx.beginPath();
    const cy = this.bedY + logH * 0.65;
    ctx.moveTo(w * 0.5 - logW * 0.8, cy);
    ctx.lineTo(w * 0.5 - logW * 0.55, cy - logH * 0.18);
    ctx.lineTo(w * 0.5 - logW * 0.3, cy + logH * 0.05);
    ctx.moveTo(w * 0.5 + logW * 0.15, cy - logH * 0.05);
    ctx.lineTo(w * 0.5 + logW * 0.4, cy + logH * 0.15);
    ctx.lineTo(w * 0.5 + logW * 0.7, cy - logH * 0.1);
    ctx.stroke();

    // Flames: additive radial-gradient particles with sine sway.
    if (sprite) {
      const sizeScale = (1 + flare) * Math.sqrt(intensity);
      for (const p of this.flames) {
        const t = p.age / p.life;
        const fadeIn = t < 0.15 ? t / 0.15 : 1;
        // Twice as many, twice as big in a flare: thin each one out so the fire stays orange, not white.
        const alpha = (fadeIn * (1 - t) ** 1.2 * 0.5) / (1 + flare * 4);
        if (alpha <= 0.01) continue;
        const r = p.size * (1 - t * 0.7) * sizeScale;
        const sway = Math.sin(p.phase + p.age * p.freq) * w * 0.015;
        const x = p.x + (w / 2 - p.x) * t * 0.55 + sway;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(sprite, x - r, p.y - r * 1.4, r * 2, r * 2.8);
      }
    }

    // Embers drifting upward.
    ctx.fillStyle = this.colours.spark;
    for (const p of this.embers) {
      const t = p.age / p.life;
      ctx.globalAlpha = Math.max(0, 1 - t);
      const x = p.x + Math.sin(p.phase + p.age * p.freq) * w * 0.02;
      ctx.fillRect(x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private log(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
  ) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(angle);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
    else ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill();
    ctx.restore();
  }
}

/** A CSS colour with a different alpha, normalised through the canvas. */
function withAlpha(ctx: CanvasRenderingContext2D, colour: string, alpha: number): string {
  ctx.fillStyle = colour;
  const normal = String(ctx.fillStyle);
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(normal);
  if (hex) {
    const [r, g, b] = [hex[1], hex[2], hex[3]].map((v) => parseInt(v ?? '0', 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgb = /^rgba?\(([^,]+),([^,]+),([^,)]+)/.exec(normal);
  if (rgb) return `rgba(${rgb[1]},${rgb[2]},${rgb[3]}, ${alpha})`;
  return normal;
}
