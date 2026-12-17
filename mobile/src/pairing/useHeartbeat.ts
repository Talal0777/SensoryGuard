import { useEffect } from 'react';
import { AppState } from 'react-native';
import NativeProtection from '../native/NativeProtection';
import { sendHeartbeat } from './deviceRepository';
import { HEARTBEAT_INTERVAL_MS } from './presence';
import type { DeviceLink } from './types';

/**
 * Keeps the parent informed about this phone.
 *
 * On Android the protection service reports by itself in the background
 * ("last seen", whether protection is on, daily Shorts counts). This hook
 * tells it which child the phone is linked to, and also reports while the
 * app is open: right away, every few minutes and when the app comes back to
 * the foreground.
 *
 * `link` is the phone's link, `null` once it is unlinked, or `undefined`
 * while that is not known yet.
 */
export function useHeartbeat(link: DeviceLink | null | undefined): void {
  const familyId = link?.familyId;
  const childId = link?.childId;
  const deviceId = link?.deviceId;
  const unlinked = link === null;

  useEffect(() => {
    if (unlinked) {
      NativeProtection?.setLink('', '');
    }
  }, [unlinked]);

  useEffect(() => {
    if (!familyId || !childId || !deviceId) {
      return;
    }
    const current: DeviceLink = {
      familyId,
      childId,
      deviceId,
      childName: '',
      pairedAtMs: null,
    };
    const report = () => {
      if (NativeProtection) {
        NativeProtection.sendHeartbeat();
      } else {
        sendHeartbeat(current);
      }
    };

    NativeProtection?.setLink(familyId, childId);
    report();
    const timer = setInterval(report, HEARTBEAT_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        report();
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [familyId, childId, deviceId]);
}
