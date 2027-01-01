import { useEffect } from 'react';
import NativeProtection from '../native/NativeProtection';

/** Open right now. One that closes must not unblock one that just opened. */
let users = 0;

/**
 * No screenshots and no screen recording while this is open, and nothing to
 * see in the list of recent apps: for the PIN and what can replace it. A child
 * could otherwise record the screen and hand the phone over to be unlocked.
 */
export function useScreenshotsBlocked(): void {
  useEffect(() => {
    users += 1;
    NativeProtection?.setScreenshotsBlocked(true);
    return () => {
      users -= 1;
      if (users === 0) {
        NativeProtection?.setScreenshotsBlocked(false);
      }
    };
  }, []);
}
