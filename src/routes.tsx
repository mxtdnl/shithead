import type { RouteObject } from 'react-router';
import { Home, NotFound, Practice, Room, Rules, Styleguide } from './screens';

export const routes: RouteObject[] = [
  { path: '/', element: <Home /> },
  { path: '/practice', element: <Practice /> },
  { path: '/room/:code', element: <Room /> },
  { path: '/rules', element: <Rules /> },
  { path: '/styleguide', element: <Styleguide /> },
  { path: '*', element: <NotFound /> },
];
