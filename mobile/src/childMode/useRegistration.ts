import { useCallback, useEffect, useRef, useState } from 'react';
import { errorCode } from '../auth/authErrors';
import { isConnectionError } from '../backend/network';
import NativeProtection, {
  type ChildModeStatus,
} from '../native/NativeProtection';
import { registerThisPhone } from './sharedPhone';

/** What to say if this phone could not be registered. */
export function registrationProblem(error: unknown): string {
  if (isConnectionError(error)) {
    return 'Setting up Child mode needs internet the first time. Check your connection and try again.';
  }
  switch (errorCode(error)) {
    // The database file for Child mode is not installed yet.
    case 'PGRST202':
    case '42883':
      return 'Child mode cannot start: our server is not ready for it yet. Everything else in SensoryGuard works as before. Please try again later.';
    case 'already_linked':
      return "This phone is linked as a child's phone. Unlink it first, then you can use Child mode here.";
    default:
      return 'This phone could not be set up for Child mode. Check your internet connection and try again.';
  }
}

/**
 * Makes this phone known as the parent's own. Needed once for each login, so
 * later starts work without internet.
 */
export function useRegistration(
  status: ChildModeStatus | null,
  parentUid: string,
): { ready: boolean; problem: string | null; retry: () => void } {
  const [problem, setProblem] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);

  const known = status !== null;
  const ready =
    status !== null && status.registered && status.parentId === parentUid;

  useEffect(() => {
    if (!known || ready || busy.current) {
      return;
    }
    busy.current = true;
    registerThisPhone(parentUid)
      .catch(error => setProblem(registrationProblem(error)))
      .finally(() => {
        busy.current = false;
      });
  }, [known, ready, parentUid, turn]);

  const retry = useCallback(() => {
    setProblem(null);
    setTurn(value => value + 1);
  }, []);

  return { ready, problem: ready ? null : problem, retry };
}

/** Reads names and limits again in the background. Without internet it waits. */
export function refreshChildren(): void {
  NativeProtection?.refreshSharedPhone().catch(() => undefined);
}
