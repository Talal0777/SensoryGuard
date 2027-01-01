import { formatAgo, getPresence } from '../family/presence';
import { isSilent, lastHeardMs, runningSession } from '../family/sessions';
import type { ChildRecord } from '../family/types';

/** After this long without contact, the parent is warned. */
export const NO_CONTACT_WARNING_MS = 24 * 60 * 60 * 1000;

export type ChildAlert = {
  key:
    | 'protection-off'
    | 'no-contact'
    | 'uninstall-protection-off'
    | 'usage-access-off'
    | 'child-mode-off'
    | 'child-mode-silent';
  tone: 'danger' | 'warning';
  title: string;
  text: string;
};

/**
 * While a child has the parent's phone:
 *   - Child mode cannot protect it (Accessibility or Usage access is off)
 *   - it has stopped reporting (phone off, offline, SensoryGuard stopped)
 */
function getChildModeAlerts(child: ChildRecord, nowMs: number): ChildAlert[] {
  const session = runningSession(child);
  if (!session) {
    return [];
  }
  const alerts: ChildAlert[] = [];
  if (session.phone?.protectionOn === false) {
    const since = session.phone.protectionChangedAtMs;
    alerts.push({
      key: 'child-mode-off',
      tone: 'danger',
      title: since
        ? `Child mode protection turned off ${formatAgo(since, nowMs)}`
        : 'Child mode protection is off',
      text: `${child.name} has ${session.phoneModel} in Child mode, but Shorts and apps are not being checked. Take the phone back and check SensoryGuard.`,
    });
  }
  if (isSilent(session, nowMs)) {
    alerts.push({
      key: 'child-mode-silent',
      tone: 'warning',
      title: `No Child mode report for ${formatAgo(
        lastHeardMs(session),
        nowMs,
      ).replace(/ ago$/, '')}`,
      text: `${session.phoneModel} was given to ${child.name} and has not reported since then. It may be switched off, offline, or SensoryGuard may have been stopped. If you already stopped Child mode there, this goes away once that phone is online. If you no longer use it, remove it in Settings.`,
    });
  }
  return alerts;
}

/** Everything the parent should know about a child, own phone first. */
export function getChildAlerts(
  child: ChildRecord,
  nowMs: number,
): ChildAlert[] {
  return [
    ...getOwnPhoneAlerts(child, nowMs),
    ...getChildModeAlerts(child, nowMs),
  ];
}

/**
 * Things the parent should know about a linked phone, most serious first:
 *   - protection (Accessibility) was switched off
 *   - the phone has not been in touch for a day (app removed, phone off)
 *   - uninstall protection is off
 *   - screen time cannot be measured (usage access is off)
 */
function getOwnPhoneAlerts(child: ChildRecord, nowMs: number): ChildAlert[] {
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
