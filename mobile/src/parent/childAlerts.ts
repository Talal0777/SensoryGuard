import { formatAgo, getPresence } from '../pairing/presence';
import type { ChildRecord } from '../pairing/types';

/** After this long without contact, the parent is warned. */
export const NO_CONTACT_WARNING_MS = 24 * 60 * 60 * 1000;

export type ChildAlert = {
  key:
    | 'protection-off'
    | 'no-contact'
    | 'uninstall-protection-off'
    | 'usage-access-off';
  tone: 'danger' | 'warning';
  title: string;
  text: string;
};

/**
 * Things the parent should know about a linked phone, most serious first:
 *   - protection (Accessibility) was switched off
 *   - the phone has not been in touch for a day (app removed, phone off)
 *   - uninstall protection is off
 *   - screen time cannot be measured (usage access is off)
 */
export function getChildAlerts(
  child: ChildRecord,
  nowMs: number,
): ChildAlert[] {
  if (child.status !== 'connected') {
    return [];
  }
  const alerts: ChildAlert[] = [];

  if (child.protectionOn === false) {
    alerts.push({
      key: 'protection-off',
      tone: 'danger',
      title: child.protectionChangedAtMs
        ? `Protection turned off ${formatAgo(
            child.protectionChangedAtMs,
            nowMs,
          )}`
        : 'Protection is turned off',
      text: `Shorts are not being checked on ${child.name}'s phone. Turn SensoryGuard protection back on in its Accessibility settings.`,
    });
  }

  const presence = getPresence(child, nowMs);
  if (
    presence.kind === 'offline' &&
    nowMs - presence.lastSeenMs >= NO_CONTACT_WARNING_MS
  ) {
    alerts.push({
      key: 'no-contact',
      tone: 'warning',
      // formatAgo gives "2 days ago" here (always a day or more).
      title: `No contact for ${formatAgo(presence.lastSeenMs, nowMs).replace(
        / ago$/,
        '',
      )}`,
      text: `${child.name}'s phone has not checked in since then. It may be switched off, offline, or SensoryGuard may have been removed.`,
    });
  }

  if (child.uninstallProtectionOn === false) {
    alerts.push({
      key: 'uninstall-protection-off',
      tone: 'warning',
      title: 'Uninstall protection is off',
      text: `SensoryGuard could be removed from ${child.name}'s phone without you knowing. Turn it on in the SensoryGuard app on that phone.`,
    });
  }

  if (child.usageAccessOn === false) {
    alerts.push({
      key: 'usage-access-off',
      tone: 'warning',
      title: 'Screen time is not being measured',
      text: `Usage access is off on ${child.name}'s phone, so screen time and its limit do not work. Turn it on in the SensoryGuard app on that phone.`,
    });
  }

  return alerts;
}
