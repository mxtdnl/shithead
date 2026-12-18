import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';
import { Home, NotFound, Practice, Room, Rules, Styleguide } from './screens';

/** Development, emulator (e2e) and test builds only: never in production. */
const DEV_ROUTES =
  import.meta.env.DEV || import.meta.env.MODE === 'emulator' || import.meta.env.MODE === 'test';

const DevTable = DEV_ROUTES
  ? lazy(() => import('./screens/DevTable/DevTable').then((m) => ({ default: m.DevTable })))
  : null;

export const routes: RouteObject[] = [
  { path: '/', element: <Home /> },
  { path: '/practice', element: <Practice /> },
  { path: '/room/:code', element: <Room /> },
  { path: '/rules', element: <Rules /> },
  { path: '/styleguide', element: <Styleguide /> },
  ...(DevTable
    ? [
        {
          path: '/dev/table',
          element: (
            <Suspense fallback={null}>
              <DevTable />
            </Suspense>
          ),
        },
      ]
    : []),
  { path: '*', element: <NotFound /> },
];
