import { useCallback, useEffect, useState } from 'react';

/** Counts down to 0, one second at a time. The timer stops at 0. */
export function useCountdown(seconds: number): [number, () => void] {
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (left <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const restart = useCallback(() => setLeft(seconds), [seconds]);
  return [left, restart];
}
