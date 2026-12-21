import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';
import { Home, Name, NotFound, Practice, Rules } from './screens';

/* Firebase-backed screens load lazily so Home and Practice never pull in the SDK. */
const Room = lazy(() => import('./screens/Room/Room').then((m) => ({ default: m.Room })));
/* The styleguide is a reference page: kept out of everyone else's first download. */
const Styleguide = lazy(() =>
  import('./screens/Styleguide/Styleguide').then((m) => ({ default: m.Styleguide })),
);
const NewTable = lazy(() =>
  import('./screens/Room/NewTable').then((m) => ({ default: m.NewTable })),
);

/** Development, emulator (e2e) and test builds only: never in production. */
const DEV_ROUTES =
  import.meta.env.DEV || import.meta.env.MODE === 'emulator' || import.meta.env.MODE === 'test';

const DevTable = DEV_ROUTES
  ? lazy(() => import('./screens/DevTable/DevTable').then((m) => ({ default: m.DevTable })))
  : null;

export const routes: RouteObject[] = [
  { path: '/', element: <Home /> },
  { path: '/practice', element: <Practice /> },
  { path: '/name', element: <Name /> },
  {
    path: '/new',
    element: (
      <Suspense fallback={null}>
        <NewTable />
      </Suspense>
    ),
  },
  {
    path: '/room/:code',
    element: (
      <Suspense fallback={null}>
        <Room />
      </Suspense>
    ),
  },
  { path: '/rules', element: <Rules /> },
  {
    path: '/styleguide',
    element: (
      <Suspense fallback={null}>
        <Styleguide />
      </Suspense>
    ),
  },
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
