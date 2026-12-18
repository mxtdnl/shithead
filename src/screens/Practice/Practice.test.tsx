import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../routes';
import { companyLine, practiceSeats, readPracticeParams } from './Practice';

function renderPractice() {
  const router = createMemoryRouter(routes, { initialEntries: ['/practice'] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  window.__practice?.driver.dispose();
  delete window.__practice;
});

describe('Practice helpers', () => {
  it('seats you first, then 1–4 house bots', () => {
    expect(practiceSeats('  Sam ', 2)).toEqual([
      { name: 'Sam' },
      { name: 'Barney', kind: 'bot' },
      { name: 'Mabel', kind: 'bot' },
    ]);
    expect(practiceSeats('Sam', 9)).toHaveLength(5);
    expect(practiceSeats('Sam', 0)).toHaveLength(2);
  });

  it('names the company', () => {
    expect(companyLine(1)).toBe('Barney joins you by the fire.');
    expect(companyLine(3)).toBe('Barney, Mabel and Reg join you by the fire.');
  });

  it('reads ?seed and ?think only when test hooks are on', () => {
    expect(readPracticeParams('?seed=5&think=0', true)).toEqual({ seed: 5, thinkMs: 0 });
    expect(readPracticeParams('?seed=x&think=-1', true)).toEqual({ seed: null, thinkMs: null });
    expect(readPracticeParams('?seed=5&think=0', false)).toEqual({ seed: null, thinkMs: null });
  });
});

describe('Practice', () => {
  it('asks for a name before dealing', async () => {
    renderPractice();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Deal me in' }));
    expect(screen.getByText('The landlord needs a name for the slate.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Practice' })).toBeInTheDocument();
  });

  it('deals a table for you and the chosen number of bots, and remembers your name', async () => {
    renderPractice();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Your name'), 'Sam');
    const bots = screen.getByRole('group', { name: 'Bots at the table' });
    await user.click(within(bots).getByRole('radio', { name: '3' }));
    expect(screen.getByText('Barney, Mabel and Reg join you by the fire.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deal me in' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Shithead table' })).toBeInTheDocument();
    const driver = window.__practice?.driver;
    if (!driver) throw new Error('No practice driver');
    const { state, seats, viewerSeat } = driver.value;
    expect(viewerSeat).toBe('s0');
    expect(state.order).toEqual(['s0', 's1', 's2', 's3']);
    expect(seats.s0).toMatchObject({ name: 'Sam', kind: 'human' });
    expect(seats.s3).toMatchObject({ name: 'Reg', kind: 'bot' });
    // Bots are ready at the deal; only you are still choosing.
    expect(state.order.filter((s) => !state.players[s].ready)).toEqual(['s0']);
    expect(localStorage.getItem('shithead.name')).toBe('Sam');
    await act(async () => {
      await driver.submit({ type: 'ready', seat: 's0' });
    });
    expect(driver.value.state.phase).toBe('play');
  });

  it('prefills the name you used last time', () => {
    localStorage.setItem('shithead.name', 'Priya');
    renderPractice();
    expect(screen.getByLabelText('Your name')).toHaveValue('Priya');
  });
});
