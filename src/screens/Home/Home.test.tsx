import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../routes';
import { NAME_KEY } from '../../state';

afterEach(() => localStorage.clear());

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Home', () => {
  it('shows the wordmark as the page heading', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Shithead' })).toBeInTheDocument();
  });

  it('offers the three ways in', () => {
    renderAt('/');
    for (const name of ['Start a table', 'Join a table', 'Practice']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('goes to practice from the Practice button', async () => {
    const router = renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(router.state.location.pathname).toBe('/practice');
  });
});

describe('Home: tables', () => {
  it('asks for a name before starting a table', async () => {
    const router = renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Start a table' }));
    expect(router.state.location.pathname).toBe('/name');
    expect(router.state.location.search).toBe('?next=%2Fnew');
  });

  it('joins by code, via the Name screen when no name is stored', async () => {
    const router = renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Join a table' }));
    await userEvent.type(screen.getByLabelText('Room code'), 'ktrb');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(router.state.location.pathname).toBe('/name');
    expect(router.state.location.search).toBe('?next=%2Froom%2FKTRB');
  });

  it('goes straight to the room when a name is stored', async () => {
    localStorage.setItem(NAME_KEY, 'Mabel');
    const router = renderAt('/');
    expect(screen.getByText('Mabel')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Join a table' }));
    await userEvent.type(screen.getByLabelText('Room code'), 'KTRB{Enter}');
    expect(router.state.location.pathname).toBe('/room/KTRB');
  });

  it('refuses a code that cannot be a room', async () => {
    renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: 'Join a table' }));
    await userEvent.type(screen.getByLabelText('Room code'), 'AB1');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByText('Room codes are four letters, like KTRB.')).toBeInTheDocument();
  });

  it('offers to change the stored name', async () => {
    localStorage.setItem(NAME_KEY, 'Mabel');
    const router = renderAt('/');
    await userEvent.click(screen.getByRole('link', { name: 'Change name' }));
    expect(router.state.location.pathname).toBe('/name');
  });
});

describe('routes', () => {
  it('/room/:code asks for a name first', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', 'true');
    const router = renderAt('/room/abcd');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Who’s drinking?' }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Froom%2FABCD');
    vi.unstubAllEnvs();
  });

  it.each([
    ['/practice', 'Practice'],
    ['/rules', 'House rules'],
    ['/styleguide', 'Styleguide'],
    ['/no-such-page', 'Wrong door'],
  ])('%s shows "%s"', async (path, heading) => {
    renderAt(path);
    // Styleguide is a lazy chunk: under a loaded test run its import can exceed the 1s default.
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
