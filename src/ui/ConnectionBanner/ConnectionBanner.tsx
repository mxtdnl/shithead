import { WifiOff } from 'lucide-react';
import styles from './ConnectionBanner.module.css';

/** DESIGN_STYLE.md §13, "Error (network)". */
export const CONNECTION_LOST = 'Lost the connection. Trying again…';

export interface ConnectionBannerProps {
  /** True while the connection is down; the banner disappears by itself when it comes back. */
  lost: boolean;
  /** Renders in place rather than fixed to the top of the screen. For the styleguide only. */
  inline?: boolean;
}

/**
 * An ember strip across the top of the screen while the database connection is lost.
 * The live region is always in the page, so screen readers hear the loss when it happens.
 */
export function ConnectionBanner({ lost, inline = false }: ConnectionBannerProps) {
  return (
    <div
      className={[styles.region, inline ? styles.inline : ''].filter(Boolean).join(' ')}
      role="status"
      aria-live="assertive"
    >
      {lost && (
        <p className={styles.banner} data-testid="connection-lost">
          <WifiOff aria-hidden="true" strokeWidth={1.75} className={styles.icon} />
          {CONNECTION_LOST}
        </p>
      )}
    </div>
  );
}
