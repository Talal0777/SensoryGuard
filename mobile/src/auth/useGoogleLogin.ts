import { useCallback, useState } from 'react';
import { getAuthErrorMessage } from './authErrors';
import { logInWithGoogle } from './authService';

/** Runs Google sign-in and exposes its busy state and error message. */
export function useGoogleLogin() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await logInWithGoogle();
      // On success the auth listener switches to the parent home screen.
    } catch (e) {
      setError(getAuthErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }, []);

  return { start, busy, error, clearError: () => setError(null) };
}
