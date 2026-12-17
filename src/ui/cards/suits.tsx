import type { SVGProps } from 'react';
import type { Suit } from '../../engine';

/**
 * Suit outlines as SVG paths on a shared 24×24 viewBox (DESIGN_STYLE.md §8.1):
 * drawn, not font glyphs, so they render identically everywhere.
 * Each is a single path, filled with the nonzero rule.
 */
export const SUIT_VIEWBOX = '0 0 24 24';

export const SUIT_PATHS: Readonly<Record<Suit, string>> = {
  S: 'M12 1.8C12.4 2.2 22 8.6 22 14c0 2.9-2.2 5-4.8 5-1.7 0-3.2-.9-4-2.2.2 2.2 1 3.9 2.6 5.4H8.2c1.6-1.5 2.4-3.2 2.6-5.4-.8 1.3-2.3 2.2-4 2.2C4.2 19 2 16.9 2 14 2 8.6 11.6 2.2 12 1.8z',
  H: 'M12 21.4c-.4-.3-10-6.6-10-12.8C2 5.4 4.5 3 7.4 3c2 0 3.7 1.1 4.6 2.8C12.9 4.1 14.6 3 16.6 3 19.5 3 22 5.4 22 8.6c0 6.2-9.6 12.5-10 12.8z',
  D: 'M12 1.5c2.6 4.1 5.4 7.5 8.5 10.5-3.1 3-5.9 6.4-8.5 10.5-2.6-4.1-5.4-7.5-8.5-10.5C6.6 9 9.4 5.6 12 1.5z',
  C: 'M12 2.2a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4zM6.8 8.9a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4zM17.2 8.9a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4zM10.7 10.5h2.6c.1 5.2 1.1 8.9 3 11.7H7.7c1.9-2.8 2.9-6.5 3-11.7z',
};

export const SUIT_NAMES: Readonly<Record<Suit, string>> = {
  C: 'clubs',
  D: 'diamonds',
  H: 'hearts',
  S: 'spades',
};

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

interface SuitIconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  suit: Suit;
  /** Accessible name; decorative when omitted. */
  title?: string;
}

/** A suit symbol in currentColor. Nest inside another SVG with x/y/width/height. */
export function SuitIcon({ suit, title, width = 24, height = 24, ...rest }: SuitIconProps) {
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const };
  return (
    <svg viewBox={SUIT_VIEWBOX} width={width} height={height} focusable="false" {...a11y} {...rest}>
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  );
}
