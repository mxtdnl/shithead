import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MatSign } from './MatSign';

describe('MatSign', () => {
  it('shows the wordmark as the level 1 heading', () => {
    render(<MatSign />);
    expect(screen.getByRole('heading', { level: 1, name: 'Shithead' })).toBeInTheDocument();
  });

  it('gives screen readers the tagline once, not the rim lettering', () => {
    const { container } = render(<MatSign />);
    expect(screen.getByText('The card game, played by the fire.')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
