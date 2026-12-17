import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from '../../routes';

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

describe('routes', () => {
  it.each([
    ['/practice', 'Practice'],
    ['/rules', 'House rules'],
    ['/styleguide', 'Styleguide'],
    ['/room/abcd', 'Table ABCD'],
    ['/no-such-page', 'Wrong door'],
  ])('%s shows "%s"', (path, heading) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });
});
