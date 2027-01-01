import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import NativeProtection, { type StopAttempt } from '../native/NativeProtection';
import { useNow } from '../shared/hooks/useNow';

export const TRY_FAILED = 'Something went wrong. Please try again.';

/**
 * What to say after a wrong try, or null while the wait says it. `problem` is
 * the first sentence, for example "That PIN is not right."
 */
export function wrongTry(
  problem: string,
  { status, waitMs, triesLeft }: StopAttempt,
): string | null {
  if (waitMs > 0) {
    return null;
  }
  if (status !== 'wrong') {
    return TRY_FAILED;
  }
  return `${problem} ${triesLeft} ${
    triesLeft === 1 ? 'try' : 'tries'
  } left before you have to wait.`;
}

/**
 * The wait after too many wrong tries. The phone keeps it, also after a
 * restart; this only shows it. The PIN, the recovery code and the account
 * password share it.
 */
export function useWait(): {
  /** Time until the next try, 0 if now. */
  waitMs: number;
  /** Takes over the wait from the answer to a try. */
  follow: (attempt: Pick<StopAttempt, 'waitMs'>) => void;
} {
  const now = useNow();
  const [wait, setWait] = useState({ lengthMs: 0, endsAtMs: 0 });

  const follow = useCallback(
    ({ waitMs }: Pick<StopAttempt, 'waitMs'>) =>
      setWait({ lengthMs: waitMs, endsAtMs: Date.now() + waitMs }),
    [],
  );

  // Read again when the app comes back: this phone's clock may have changed.
  useEffect(() => {
    let active = true;
    const read = () => {
      NativeProtection?.getChildMode()
        .then(status => {
          if (active) {
            follow(status);
          }
        })
        .catch(() => undefined); // The next try gives the answer.
    };
    read();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        read();
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [follow]);

  return {
    waitMs: Math.min(wait.lengthMs, Math.max(0, wait.endsAtMs - now)),
    follow,
  };
}
