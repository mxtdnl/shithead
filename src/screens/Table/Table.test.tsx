import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LocalDriver } from '../../drivers';
import { legalMoves } from '../../engine';
import { Table } from './Table';

const seats = [{ name: 'Sam' }, { name: 'Alex' }];

describe('Table', () => {
  it('runs a game from rearrange to the first play', async () => {
    const driver = new LocalDriver({ seats, seed: 11, firstSeat: 0 });
    render(<Table driver={driver} onLeave={() => {}} />);
    const user = userEvent.setup();
    expect(screen.getAllByText('Set out your table cards').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Ready' }));
    expect(screen.getByRole('button', { name: 'Ready — waiting' })).toBeDisabled();

    await act(() => driver.submit({ type: 'ready', seat: 's1' }));
    expect(screen.getByText('Your round')).toBeInTheDocument();

    const hand = screen.getByRole('group', { name: 'Your hand' });
    const first = within(hand).getAllByRole('button', { name: /playable$/ })[0];
    if (!first) throw new Error('Nothing playable');
    await user.click(first);
    await user.click(screen.getByRole('button', { name: /^Play / }));
    expect(driver.value.state.last).toMatchObject({ type: 'play', seat: 's0' });
    expect(screen.getAllByText("Alex's round").length).toBeGreaterThan(0);
    expect(screen.getByText(/^Sam played .+\. Alex's round\.$/)).toBeInTheDocument();
  });

  it('shows the WinnerSign with Rematch and Leave when the game is over', async () => {
    const driver = new LocalDriver({ seats, seed: 11 });
    const onRematch = vi.fn();
    const onLeave = vi.fn();
    // Play the game out with the first non-pickup move each turn, then sit down.
    for (const seat of ['s0', 's1'] as const) await driver.submit({ type: 'ready', seat });
    for (let i = 0; i < 2000 && driver.value.state.phase === 'play'; i++) {
      const s = driver.value.state;
      const moves = legalMoves(s, s.turn);
      const move = moves.find((m) => m.type !== 'pickup') ?? moves[0];
      if (!move) break;
      await driver.submit(move);
    }
    render(<Table driver={driver} onRematch={onRematch} onLeave={onLeave} />);
    expect(driver.value.state.phase).toBe('finished');
    const sign = screen.getByRole('group', { name: 'Game over' });
    expect(within(sign).getByRole('heading', { name: /wins!$/ })).toBeInTheDocument();
    expect(within(sign).getByText(/^Shithead: /)).toBeInTheDocument();
    await userEvent.click(within(sign).getByRole('button', { name: 'Rematch' }));
    expect(onRematch).toHaveBeenCalledTimes(1);
    await userEvent.click(within(sign).getByRole('button', { name: 'Leave' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
