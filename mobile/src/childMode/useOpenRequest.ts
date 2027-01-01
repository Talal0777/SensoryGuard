import { useEffect, useRef } from 'react';
import NativeProtection from '../native/NativeProtection';

/**
 * Follows the quick settings button, the notification and the "still using"
 * question: each only opens a screen (see OpenRequest.kt). A request is given
 * once, to the first screen that is `ready` for it.
 */
export function useOpenRequest(
  ready: boolean,
  open: (screen: string) => void,
): void {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });

  useEffect(() => {
    if (!ready) {
      return undefined;
    }
    const take = () => {
      const screen = NativeProtection?.takeOpenRequest();
      if (screen) {
        latest.current(screen);
      }
    };
    const requests = NativeProtection?.onOpenRequest(take);
    // It may have opened the app.
    take();
    return () => requests?.remove();
  }, [ready]);
}
