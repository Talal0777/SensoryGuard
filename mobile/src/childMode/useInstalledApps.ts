import { useCallback, useEffect, useState } from 'react';
import NativeProtection, {
  type InstalledApp,
} from '../native/NativeProtection';

/** The apps to choose from. Null while they are read, which takes a moment. */
export function useInstalledApps(): {
  apps: InstalledApp[] | null;
  failed: boolean;
  retry: () => void;
} {
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    NativeProtection?.getInstalledApps()
      .then(list => active && setApps(list))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [turn]);

  const retry = useCallback(() => setTurn(value => value + 1), []);
  return { apps, failed, retry };
}
