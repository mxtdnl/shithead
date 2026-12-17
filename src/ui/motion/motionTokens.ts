/**
 * Motion tokens read from tokens.css at animation time, so the
 * prefers-reduced-motion overrides in tokens.css apply (DESIGN_STYLE.md §11).
 */
export interface MotionTokens {
  instant: number;
  fast: number;
  base: number;
  slow: number;
  burn: number;
  stagger: number;
  flareHold: number;
  flareFade: number;
  easeOut: string;
  easeInOut: string;
  easeSettle: string;
  easeToss: string;
  arcLift: number;
  shake: number;
}

/** "220ms" → 220, "0.2s" → 200; NaN-safe. */
export function parseDuration(value: string): number {
  const v = value.trim();
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return 0;
  return v.endsWith('ms') ? n : v.endsWith('s') ? n * 1000 : n;
}

export function readMotionTokens(root: Element = document.documentElement): MotionTokens {
  const style = getComputedStyle(root);
  const get = (name: string) => style.getPropertyValue(name).trim();
  const dur = (name: string) => parseDuration(get(name));
  const px = (name: string) => parseFloat(get(name)) || 0;
  const ease = (name: string) => get(name) || 'ease';
  return {
    instant: dur('--dur-instant'),
    fast: dur('--dur-fast'),
    base: dur('--dur-base'),
    slow: dur('--dur-slow'),
    burn: dur('--dur-burn'),
    stagger: dur('--dur-deal-stagger'),
    flareHold: dur('--dur-flare-hold'),
    flareFade: dur('--dur-flare-fade'),
    easeOut: ease('--ease-out'),
    easeInOut: ease('--ease-in-out'),
    easeSettle: ease('--ease-settle'),
    easeToss: ease('--ease-toss'),
    arcLift: px('--motion-arc-lift'),
    shake: px('--motion-shake'),
  };
}
