import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { documentTitle, useDocumentTitle } from './useDocumentTitle';

function Page({ title }: { title?: string }) {
  useDocumentTitle(title);
  return null;
}

describe('useDocumentTitle', () => {
  it('names the page, then the site', () => {
    expect(documentTitle('House rules')).toBe('House rules · Shithead');
    expect(documentTitle()).toBe('Shithead');
  });

  it('sets and updates document.title', () => {
    const { rerender } = render(<Page title="Practice" />);
    expect(document.title).toBe('Practice · Shithead');
    rerender(<Page />);
    expect(document.title).toBe('Shithead');
  });
});
