import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fullDeck } from '../../engine';
import { Card } from './Card';
import { CardFace } from './CardFace';
import { pipLayout } from './geometry';

describe('Card', () => {
  it('is an image named after the card when not interactive', () => {
    render(<Card card="9H" size="pile" />);
    expect(screen.getByRole('img', { name: 'Nine of hearts' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    ['playable', 'Nine of hearts, playable'],
    ['unplayable', 'Nine of hearts, not playable'],
    ['selected', 'Nine of hearts, selected'],
    ['resting', 'Nine of hearts'],
  ] as const)('labels the %s state', (state, name) => {
    render(<Card card="9H" size="hand" state={state} onActivate={() => {}} />);
    expect(screen.getByRole('button', { name })).toHaveAttribute('data-state', state);
  });

  it('is a button when interactive and activates with Enter and Space', async () => {
    const onActivate = vi.fn();
    render(<Card card="TS" size="hand" state="playable" onActivate={onActivate} />);
    await userEvent.tab();
    const button = screen.getByRole('button', { name: 'Ten of spades, playable' });
    expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it('keeps unplayable cards focusable but inert', async () => {
    const onActivate = vi.fn();
    render(<Card card="4C" size="hand" state="unplayable" onActivate={onActivate} />);
    await userEvent.tab();
    const button = screen.getByRole('button', { name: 'Four of clubs, not playable' });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('hides the face when face down', () => {
    const { container } = render(
      <Card card="AS" size="table" faceDown label="Face-down card 2 of 3" onActivate={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Face-down card 2 of 3' })).toBeInTheDocument();
    expect(container.querySelector('[data-card]')).toBeNull();
  });

  it('names an unknown face-down card', () => {
    render(<Card size="opponent" />);
    expect(screen.getByRole('img', { name: 'Face-down card' })).toBeInTheDocument();
  });

  it('sizes itself from the card tokens', () => {
    render(<Card card="2D" size="opponent" />);
    expect(screen.getByRole('img', { name: 'Two of diamonds' })).toHaveClass('opponent');
  });
});

describe('CardFace', () => {
  it('draws all 52 cards', () => {
    const { container } = render(
      <>
        {fullDeck().map((card) => (
          <CardFace key={card} card={card} />
        ))}
      </>,
    );
    expect(container.querySelectorAll('svg[data-card]')).toHaveLength(52);
  });

  it('draws ranks as outlines, not text, so the accessible name is the only text', () => {
    const { container } = render(<CardFace card="TH" />);
    expect(container.querySelectorAll('text')).toHaveLength(0);
    expect(container.textContent).toBe('');
  });

  it('prints the corner index twice: two glyphs for "10" in each corner', () => {
    const { container } = render(<CardFace card="TH" />);
    expect(container.querySelectorAll('.index > path')).toHaveLength(4);
  });

  it('adds a large letter to court cards', () => {
    const { container } = render(<CardFace card="QD" />);
    expect(container.querySelectorAll('.index > path')).toHaveLength(3);
  });
});

describe('pipLayout', () => {
  it.each([
    ['2', 2],
    ['5', 5],
    ['7', 7],
    ['9', 9],
    ['T', 10],
    ['A', 0],
    ['K', 0],
  ] as const)('%s has %i pips', (rank, n) => {
    expect(pipLayout(rank)).toHaveLength(n);
  });
});
