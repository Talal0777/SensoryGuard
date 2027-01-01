import { formatLastSeen, getPresence } from '../family/presence';
import { describeRunning, runningSession } from '../family/sessions';
import type { ChildRecord } from '../family/types';
import type { StatusTone } from '../shared/components/StatusPill';

export type PresenceText = {
  tone: StatusTone;
  /**
   * "Online", "Offline", "Connected" or "Waiting to link"; for a child without
   * a phone "In Child mode" or "No phone of their own".
   */
  label: string;
  /** Last seen and phone model, when known. */
  detail: string | null;
};

/** Nothing is missing here: the child uses a parent's phone. */
function describeWithoutPhone(child: ChildRecord, nowMs: number): PresenceText {
  const session = runningSession(child);
  if (!session) {
    return { tone: 'neutral', label: 'No phone of their own', detail: null };
  }
  const { live, text } = describeRunning(session, nowMs);
  return live
    ? { tone: 'success', label: 'In Child mode', detail: session.phoneModel }
    : { tone: 'neutral', label: 'Child mode', detail: text };
}

/** What to show under a child's name about their phone. */
export function describePresence(
  child: ChildRecord,
  nowMs: number,
): PresenceText {
  const presence = getPresence(child, nowMs);
  switch (presence.kind) {
    case 'waiting':
      if (child.usesChildMode) {
        return describeWithoutPhone(child, nowMs);
      }
      return { tone: 'warning', label: 'Waiting to link', detail: null };
    case 'online':
      return { tone: 'success', label: 'Online', detail: child.deviceModel };
    case 'offline':
      return {
        tone: 'neutral',
        label: 'Offline',
        detail: [formatLastSeen(presence.lastSeenMs, nowMs), child.deviceModel]
          .filter(Boolean)
          .join(' · '),
      };
    default:
      return { tone: 'success', label: 'Connected', detail: child.deviceModel };
  }
}
