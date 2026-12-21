import { useEffect } from 'react';

export const SITE_NAME = 'Shithead';

/** "House rules · Shithead"; the bare site name for Home. */
export function documentTitle(page?: string): string {
  return page ? `${page} · ${SITE_NAME}` : SITE_NAME;
}

/** Sets the page title for a route while it is shown (WCAG 2.4.2). */
export function useDocumentTitle(page?: string): void {
  const title = documentTitle(page);
  useEffect(() => {
    document.title = title;
  }, [title]);
}
