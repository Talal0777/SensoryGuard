import { useEffect } from 'react';
import { AppState } from 'react-native';
import { sendHeartbeat } from './deviceRepository';
import { HEARTBEAT_INTERVAL_MS } from './presence';
import type { DeviceLink } from './types';

/**
 * While this phone is linked and the app is open, tells Firebase it is
 * active: right away, every few minutes, and whenever the app comes back to
 * the foreground. (The background protection service will take this over.)
 */
export function useHeartbeat(link: DeviceLink | null): void {
  const familyId = link?.familyId;
  const childId = link?.childId;
  const deviceId = link?.deviceId;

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
    sendHeartbeat(current);
    const timer = setInterval(
      () => sendHeartbeat(current),
      HEARTBEAT_INTERVAL_MS,
    );
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        sendHeartbeat(current);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [familyId, childId, deviceId]);
}
