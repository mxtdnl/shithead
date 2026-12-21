import { useEffect, useState } from 'react';
import type { Database } from 'firebase/database';
import { watchConnection } from '../../net';

/** True while an established connection to the database is down (it recovers by itself). */
export function useConnectionLost(db: Database): boolean {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const stop = watchConnection(db, (connected) => setLost(!connected));
    return () => {
      stop();
      setLost(false);
    };
  }, [db]);
  return lost;
}
