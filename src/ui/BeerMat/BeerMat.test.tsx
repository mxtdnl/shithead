import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BeerMat } from './BeerMat';

describe('BeerMat', () => {
  it('is a labelled image with the motto on the rim', () => {
    render(<BeerMat />);
    const mat = screen.getByRole('img', { name: 'Beer mat' });
    expect(mat.querySelector('textPath')).toHaveTextContent('Shithead · The Snug');
  });
});
