import { formatLastSeen, getPresence } from '../pairing/presence';
import type { ChildRecord } from '../pairing/types';
import type { StatusTone } from '../shared/components/StatusPill';

export type PresenceText = {
  tone: StatusTone;
  /** "Online", "Offline", "Connected" or "Waiting to link". */
  label: string;
  /** Last seen and phone model, when known. */
  detail: string | null;
};

/** What to show under a child's name about their phone. */
export function describePresence(
  child: ChildRecord,
  nowMs: number,
): PresenceText {
  const presence = getPresence(child, nowMs);
  switch (presence.kind) {
    case 'waiting':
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
