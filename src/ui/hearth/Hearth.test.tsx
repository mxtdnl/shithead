import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Flicker, FLARE_PEAK, flareAmount, FLICKER, Fire } from './fire';
import { Hearth } from './Hearth';
import { flare, hearth } from './hearthStore';

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: reduce && query.includes('reduce'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('flareAmount', () => {
  const timing = { flareHold: 200, flareFade: 500 };
  it('holds at the peak for 200ms, then eases back to idle over 500ms', () => {
    expect(flareAmount(-1, timing)).toBe(0);
    expect(flareAmount(0, timing)).toBe(1);
    expect(flareAmount(200, timing)).toBe(1);
    const mid = flareAmount(450, timing);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(flareAmount(700, timing)).toBe(0);
    expect(flareAmount(5000, timing)).toBe(0);
  });
});

describe('Flicker', () => {
  it('stays within ±0.06 and changes smoothly', () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const flicker = new Flicker(random);
    let prev = flicker.value(0);
    for (let t = 33; t < 20_000; t += 33) {
      const v = flicker.value(t);
      expect(Math.abs(v)).toBeLessThanOrEqual(FLICKER);
      expect(Math.abs(v - prev)).toBeLessThan(0.01);
      prev = v;
    }
  });
});

describe('Fire', () => {
  it('reaches the flare peak, plus flicker, and returns to idle', () => {
    const fire = new Fire(
      { flameCore: '', flameMid: '', flameEdge: '', spark: '', log: '', crack: '' },
      { flareHold: 200, flareFade: 500 },
      () => 0.5,
    );
    expect(Math.abs(fire.intensity(1000) - 1)).toBeLessThanOrEqual(FLICKER);
    fire.flare(2000);
    expect(Math.abs(fire.intensity(2100) - FLARE_PEAK)).toBeLessThanOrEqual(FLICKER);
    expect(Math.abs(fire.intensity(3000) - 1)).toBeLessThanOrEqual(FLICKER);
  });
});

describe('Hearth', () => {
  it('renders a static fire and no canvas under reduced motion', () => {
    mockReducedMotion(true);
    const { container } = render(<Hearth />);
    expect(container.querySelector('canvas')).toBeNull();
    expect(container.querySelector('[data-hearth]')).toHaveAttribute('aria-hidden', 'true');
    expect(document.documentElement.style.getPropertyValue('--fire-intensity')).toBe('');
  });

  it('renders a canvas otherwise, and registers itself as the burn target', () => {
    mockReducedMotion(false);
    const { container, unmount } = render(<Hearth />);
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(hearth.targetRect()).not.toBeNull();
    unmount();
    expect(hearth.targetRect()).toBeNull();
  });

  it('passes flare() to every listener', () => {
    const listener = vi.fn();
    const off = hearth.onFlare(listener);
    flare();
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    flare();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
