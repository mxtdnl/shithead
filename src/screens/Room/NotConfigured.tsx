import { Link } from 'react-router';
import { PlaceholderScreen } from '../../ui';

export const NOT_CONFIGURED_TITLE = 'The pub’s not open yet';

/**
 * Shown instead of a live table when this build has no Firebase project
 * (VITE_FIREBASE_* unset): a clear message rather than a crash.
 */
export function NotConfigured() {
  return (
    <PlaceholderScreen title={NOT_CONFIGURED_TITLE}>
      <p role="alert">
        Live tables need a Firebase project, and this copy of the game hasn’t been given one. The
        house bots are always up for a game, though.
      </p>
      <p>
        <Link to="/practice">Practise against the bots</Link>
      </p>
    </PlaceholderScreen>
  );
}
