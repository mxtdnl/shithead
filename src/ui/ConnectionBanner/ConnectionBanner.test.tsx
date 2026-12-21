import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CONNECTION_LOST, ConnectionBanner } from './ConnectionBanner';

describe('ConnectionBanner', () => {
  it('says nothing while connected, but keeps its live region in the page', () => {
    render(<ConnectionBanner lost={false} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('announces a lost connection with the house copy', () => {
    const { rerender } = render(<ConnectionBanner lost={false} />);
    rerender(<ConnectionBanner lost />);
    expect(screen.getByRole('status')).toHaveTextContent(CONNECTION_LOST);
    expect(CONNECTION_LOST).toBe('Lost the connection. Trying again…');
    rerender(<ConnectionBanner lost={false} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
