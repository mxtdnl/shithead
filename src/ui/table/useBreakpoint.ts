import { useSyncExternalStore } from 'react';
import { breakpointFor, type Breakpoint } from './layoutSeats';

function current(): Breakpoint {
  return typeof window === 'undefined' ? 'desktop' : breakpointFor(window.innerWidth);
}

function subscribe(onChange: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  // --bp-md and --bp-lg.
  const queries = ['(min-width: 768px)', '(min-width: 1024px)'].map((q) => window.matchMedia(q));
  for (const q of queries) q.addEventListener('change', onChange);
  return () => {
    for (const q of queries) q.removeEventListener('change', onChange);
  };
}

/** Layout breakpoint for the table scene (DESIGN_STYLE.md §2.1). */
export function useBreakpoint(): Breakpoint {
  return useSyncExternalStore(subscribe, current, () => 'desktop');
}
