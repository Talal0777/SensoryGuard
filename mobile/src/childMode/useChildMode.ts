import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NativeProtection, {
  type ChildModeStatus,
} from '../native/NativeProtection';

export type ChildModeState = {
  /** Null until the first answer. */
  status: ChildModeStatus | null;
  /** The phone did not answer, and there is nothing to show. */
  failed: boolean;
  refresh: () => Promise<void>;
};

/**
 * Child mode on this phone: read when the screen opens, after every change,
 * when the app comes back, and every `pollMs` if given.
 */
export function useChildMode(pollMs?: number): ChildModeState {
  const [status, setStatus] = useState<ChildModeStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const next = await NativeProtection?.getChildMode();
      if (!mounted.current) {
        return;
      }
      setFailed(!next);
      if (next) {
        // Keeps the same object when nothing changed, so nothing is redrawn.
        setStatus(current =>
          JSON.stringify(current) === JSON.stringify(next) ? current : next,
        );
      }
    } catch {
      if (mounted.current) {
        setFailed(true);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    const changes = NativeProtection?.onChildModeChanged(() => {
      refresh();
    });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      mounted.current = false;
      changes?.remove();
      appState.remove();
    };
  }, [refresh]);

  useEffect(() => {
    if (!pollMs) {
      return undefined;
    }
    const timer = setInterval(refresh, pollMs);
    return () => clearInterval(timer);
  }, [pollMs, refresh]);

  return { status, failed: failed && !status, refresh };
}
