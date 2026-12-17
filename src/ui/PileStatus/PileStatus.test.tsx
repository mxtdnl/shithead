import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { pileRequirement, type Card } from '../../engine';
import { PileStatus } from './PileStatus';
import { pileStatusText } from './pileStatusText';

const text = (pile: Card[]) => pileStatusText(pileRequirement(pile));

describe('pileStatusText', () => {
  it.each<[Card[], string]>([
    [[], 'Anything goes'],
    [['3H'], 'Anything goes'],
    [['3H', '3S'], 'Anything goes'],
    [['2C'], 'Anything goes'],
    [['2C', '3D'], 'Anything goes'],
    [['9H'], 'Beat 9'],
    [['TD', '5S'], 'Beat 5'],
    [['QS'], 'Beat Queen'],
    [['7C'], '7 or lower'],
    [['9H', '3S'], 'Beat 9 (under the 3)'],
    [['7C', '3S', '3D'], '7 or lower (under the 3)'],
  ])('%j reads "%s"', (pile, expected) => {
    expect(text(pile)).toBe(expected);
  });
});

describe('PileStatus', () => {
  it('announces changes politely', () => {
    render(<PileStatus requirement={pileRequirement(['9H'])} />);
    const plaque = screen.getByText('Beat 9').parentElement;
    expect(plaque).toHaveAttribute('aria-live', 'polite');
  });
});
