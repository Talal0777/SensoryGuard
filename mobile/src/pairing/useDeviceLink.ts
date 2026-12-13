import { useCallback, useEffect, useState } from 'react';
import {
  ensureDeviceSignedIn,
  subscribeToDeviceLink,
} from './deviceRepository';
import type { DeviceLink } from './types';

export type DeviceLinkState =
  | { status: 'loading' }
  | { status: 'unlinked'; deviceId: string }
  | { status: 'linked'; deviceId: string; link: DeviceLink }
  | { status: 'error'; message: string };

/**
 * Signs the child's phone in anonymously, then watches whether it is linked
 * to a parent. Updates live, so the screen changes as soon as pairing succeeds.
 */
export function useDeviceLink(): DeviceLinkState & { retry: () => void } {
  const [state, setState] = useState<DeviceLinkState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let active = true;

    setState({ status: 'loading' });
    ensureDeviceSignedIn()
      .then(deviceId => {
        if (!active) {
          return;
        }
        unsubscribe = subscribeToDeviceLink(
          deviceId,
          link =>
            setState(
              link
                ? { status: 'linked', deviceId, link }
                : { status: 'unlinked', deviceId },
            ),
          () =>
            setState({
              status: 'error',
              message:
                "Couldn't check this phone's link. Check your internet connection.",
            }),
        );
      })
      .catch(() => {
        if (active) {
          setState({
            status: 'error',
            message:
              "Couldn't connect to SensoryGuard. Check your internet connection.",
          });
        }
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt(n => n + 1), []);
  return { ...state, retry };
}
