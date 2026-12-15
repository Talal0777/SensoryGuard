import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import NativeProtection, {
  type ProtectionStatus,
} from '../native/NativeProtection';

/** How often the screen re-reads the status while it is open. */
export const STATUS_POLL_MS = 2000;

type State = {
  /** False where the native module is missing (not Android). */
  available: boolean;
  status: ProtectionStatus | null;
  refresh: () => void;
};

/**
 * Reads the protection status from the native side: when the screen opens,
 * every couple of seconds, and when the user returns from Android settings.
 */
export function useProtectionStatus(): State {
  const [status, setStatus] = useState<ProtectionStatus | null>(null);

  const refresh = useCallback(() => {
    NativeProtection?.getStatus()
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!NativeProtection) {
      return;
    }
    refresh();
    const timer = setInterval(refresh, STATUS_POLL_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);

  return { available: NativeProtection != null, status, refresh };
}
