import type { ReactNode, SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** Accessible name. Without it the icon is decorative (aria-hidden). */
  title?: string;
}

interface BaseProps extends IconProps {
  children: ReactNode;
}

/**
 * Shared frame for the custom icons: a 24px grid, 1.75px round strokes in
 * currentColor (DESIGN_STYLE.md §10). Width and height default to the 24px
 * grid; nested inside a card SVG, pass x, y, width and height in card units.
 */
export function IconBase({ title, children, width = 24, height = 24, ...rest }: BaseProps) {
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const };
  return (
    <svg
      viewBox="0 0 24 24"
      width={width}
      height={height}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...a11y}
      {...rest}
    >
      {children}
    </svg>
  );
}
