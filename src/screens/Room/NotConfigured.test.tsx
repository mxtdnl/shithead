import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REQUIRED_FIREBASE_KEYS } from '../../net/config';
import { routes } from '../../routes';
import { NAME_KEY } from '../../state';

/* A build without VITE_FIREBASE_* values: live-table routes explain, rather than crash. */
beforeEach(() => {
  vi.stubEnv('VITE_USE_EMULATORS', 'false');
  for (const key of REQUIRED_FIREBASE_KEYS) vi.stubEnv(key, '');
  localStorage.setItem(NAME_KEY, 'Sam');
});

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});

describe('Firebase not configured', () => {
  for (const path of ['/new', '/room/KTRB']) {
    it(`${path} says the pub is not open yet and offers practice`, async () => {
      const router = createMemoryRouter(routes, { initialEntries: [path] });
      render(<RouterProvider router={router} />);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'The pub’s not open yet' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Live tables need a Firebase project');
      expect(screen.getByRole('link', { name: 'Practise against the bots' })).toHaveAttribute(
        'href',
        '/practice',
      );
    });
  }
});
