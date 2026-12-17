import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chalkboard } from './Chalkboard';

describe('Chalkboard', () => {
  it('shows the room code and a scores table', () => {
    render(
      <Chalkboard
        roomCode="ABCD"
        scores={[
          { name: 'Sam', wins: 3, shitheads: 1, games: 5 },
          { name: 'Alex', wins: 2, shitheads: 4, games: 5 },
        ]}
      />,
    );
    const board = screen.getByRole('region', { name: 'Chalkboard for table ABCD' });
    expect(within(board).getByTestId('room-code')).toHaveTextContent('ABCD');
    const table = within(board).getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Name', 'Wins', 'Shithead', 'Games']);
    const alex = within(table).getByRole('row', { name: /Alex/ });
    expect(
      within(alex)
        .getAllByRole('cell')
        .map((td) => td.textContent),
    ).toEqual(['2', '4', '5']);
  });

  it('says when no games have been played', () => {
    render(<Chalkboard roomCode="ABCD" scores={[]} />);
    expect(screen.getByText('No games yet')).toBeInTheDocument();
  });
});
