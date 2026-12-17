import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PubSign } from './PubSign';

describe('PubSign', () => {
  it('shows the wordmark as a level 1 heading by default', () => {
    render(<PubSign />);
    expect(screen.getByRole('heading', { level: 1, name: 'Shithead' })).toBeInTheDocument();
  });

  it('can sit lower in the outline', () => {
    render(<PubSign level={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Shithead' })).toBeInTheDocument();
  });
});
