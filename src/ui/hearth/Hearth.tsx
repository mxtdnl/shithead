import { useEffect, useRef } from 'react';
import { readMotionTokens } from '../motion/motionTokens';
import { useReducedMotion } from '../motion/useReducedMotion';
import { Fire, type FireColours } from './fire';
import { hearth } from './hearthStore';
import styles from './Hearth.module.css';

export interface HearthProps {
  /**
   * Record each frame's script time as a "hearth-frame" performance measure.
   * For the styleguide's performance check only.
   */
  measure?: boolean;
  className?: string;
}

/** 30 fps cap. */
const FRAME_MS = 1000 / 30;
/** Small allowance so a 60 Hz display does not drop to 20 fps. */
const FRAME_SLACK_MS = 4;
const MAX_DPR = 2;

function readColours(): FireColours {
  const style = getComputedStyle(document.documentElement);
  const get = (name: string) => style.getPropertyValue(name).trim();
  return {
    flameCore: get('--color-flame-core'),
    flameMid: get('--color-flame-mid'),
    flameEdge: get('--color-flame-edge'),
    spark: get('--color-ember-spark'),
    log: get('--color-log'),
    crack: get('--color-log-crack'),
  };
}

/**
 * The inglenook fire (DESIGN_STYLE.md §7): stone surround and oak lintel in
 * CSS, flames on a canvas. Each frame sets --fire-intensity on the root.
 * Under reduced motion it is a static CSS fire, and a flare is a brief glow.
 */
export function Hearth({ measure = false, className }: HearthProps) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const fireboxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  // The burn animation flies to the firebox.
  useEffect(() => {
    const firebox = fireboxRef.current;
    hearth.register(firebox);
    return () => {
      hearth.register(null);
    };
  }, []);

  // Reduced motion: no canvas, intensity stays at 1, a flare is a short glow pulse.
  useEffect(() => {
    if (!reduced) return;
    document.documentElement.style.removeProperty('--fire-intensity');
    return hearth.onFlare(() => {
      const glow = glowRef.current;
      if (!glow || typeof glow.animate !== 'function') return;
      const { flareHold, flareFade } = readMotionTokens();
      glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], {
        duration: Math.max(1, flareHold + flareFade),
        easing: 'ease-out',
      });
    });
  }, [reduced]);

  // Animated fire.
  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    const firebox = fireboxRef.current;
    const root = rootRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !firebox || !root || !ctx) return;

    const docRoot = document.documentElement;
    const { flareHold, flareFade } = readMotionTokens();
    const fire = new Fire(readColours(), { flareHold, flareFade });
    let raf = 0;
    let last = -Infinity;
    let onScreen = true;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const w = firebox.clientWidth;
      const h = firebox.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      fire.resize(w, h, dpr);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - FRAME_SLACK_MS) return;
      last = now;
      const start = measure ? performance.now() : 0;
      const intensity = fire.frame(ctx, now);
      docRoot.style.setProperty('--fire-intensity', intensity.toFixed(3));
      if (measure) performance.measure('hearth-frame', { start, end: performance.now() });
    };

    const running = () => raf !== 0;
    const start = () => {
      if (running() || document.visibilityState === 'hidden' || !onScreen) return;
      last = -Infinity;
      raf = requestAnimationFrame(tick);
      root.dataset.running = 'true';
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      root.dataset.running = 'false';
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };

    resize();
    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(firebox);
    // Off-screen fires do not burn the battery either.
    const intersection =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            onScreen = entry?.isIntersecting ?? true;
            if (onScreen) start();
            else stop();
          })
        : null;
    intersection?.observe(firebox);
    document.addEventListener('visibilitychange', onVisibility);
    const offFlare = hearth.onFlare(() => fire.flare(performance.now()));
    start();

    return () => {
      stop();
      offFlare();
      document.removeEventListener('visibilitychange', onVisibility);
      resizeObserver?.disconnect();
      intersection?.disconnect();
      docRoot.style.removeProperty('--fire-intensity');
    };
  }, [reduced, measure]);

  return (
    <div
      ref={rootRef}
      className={[styles.hearth, className ?? ''].filter(Boolean).join(' ')}
      data-hearth=""
      data-running="false"
      aria-hidden="true"
    >
      <div className={styles.lintel} />
      <div ref={fireboxRef} className={styles.firebox}>
        {reduced ? (
          <div className={styles.staticFire}>
            <span className={styles.staticLog} />
            <span className={styles.staticLog} />
          </div>
        ) : (
          <canvas ref={canvasRef} className={styles.canvas} data-hearth-canvas="" />
        )}
        <div ref={glowRef} className={styles.flareGlow} />
      </div>
    </div>
  );
}
