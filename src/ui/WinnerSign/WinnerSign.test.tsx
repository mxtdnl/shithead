import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WinnerSign, shitheadLine } from './WinnerSign';

describe('shitheadLine', () => {
  it('names the Shithead and their cards', () => {
    expect(shitheadLine([{ name: 'Sam', cards: 7 }])).toBe('Shithead: Sam (7 cards)');
    expect(shitheadLine([{ name: 'Sam', cards: 1 }])).toBe('Shithead: Sam (1 card)');
    expect(
      shitheadLine([
        { name: 'Sam', cards: 4 },
        { name: 'Jo', cards: 4 },
        { name: 'Alex', cards: 4 },
      ]),
    ).toBe('Shithead: Sam, Jo and Alex (4 cards)');
    expect(shitheadLine([])).toBeNull();
  });
});

describe('WinnerSign', () => {
  it('announces the winner and offers Rematch to the host', async () => {
    const onRematch = vi.fn();
    render(
      <WinnerSign
        winnerName="Alex"
        shitheads={[{ name: 'Sam', cards: 7 }]}
        isHost
        onRematch={onRematch}
        onLeave={() => {}}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Alex wins!' })).toBeInTheDocument();
    expect(screen.getByText('Shithead: Sam (7 cards)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Rematch' }));
    expect(onRematch).toHaveBeenCalledOnce();
  });

  it('offers only Leave to guests', async () => {
    const onLeave = vi.fn();
    render(
      <WinnerSign
        winnerName="Alex"
        shitheads={[]}
        isHost={false}
        onRematch={() => {}}
        onLeave={onLeave}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Rematch' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onLeave).toHaveBeenCalledOnce();
  });
});
