import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/source-sans-3';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/700.css';
import './styles/tokens.css';
import './styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { routes } from './routes';
import { startSound } from './screens/sound';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

startSound();

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={createBrowserRouter(routes)} />
  </StrictMode>,
);
