import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { NAME_KEY } from '../../state';
import { Name, safeNext } from './Name';

afterEach(() => localStorage.clear());

function renderName(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/name', element: <Name /> },
      { path: '*', element: <p>elsewhere</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('Name', () => {
  it('stores a trimmed name and goes on to next', async () => {
    const router = renderName('/name?next=/room/ABCD');
    await userEvent.type(screen.getByLabelText('Your name'), '  Mabel  ');
    await userEvent.click(screen.getByRole('button', { name: 'That’s me' }));
    expect(localStorage.getItem(NAME_KEY)).toBe('Mabel');
    expect(router.state.location.pathname).toBe('/room/ABCD');
  });

  it('refuses an empty name', async () => {
    const router = renderName('/name?next=/new');
    await userEvent.click(screen.getByRole('button', { name: 'That’s me' }));
    expect(screen.getByText('The landlord needs a name for the slate.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/name');
  });

  it('pre-fills a stored name for editing', () => {
    localStorage.setItem(NAME_KEY, 'Reg');
    renderName('/name');
    expect(screen.getByLabelText('Your name')).toHaveValue('Reg');
    expect(screen.getByRole('heading', { level: 1, name: 'Change your name' })).toBeInTheDocument();
  });

  it('only follows same-site paths', () => {
    expect(safeNext('/room/ABCD')).toBe('/room/ABCD');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
});
