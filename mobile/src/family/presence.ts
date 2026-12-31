import type { ChildRecord } from './types';

/** How often a linked phone reports that it is active. */
export const HEARTBEAT_INTERVAL_MS = 60 * 1000;

/**
 * A phone counts as online if it reported within this window: two missed
 * heartbeats plus a margin for a slow network.
 */
export const ONLINE_WINDOW_MS = 2 * HEARTBEAT_INTERVAL_MS + 60 * 1000;

export type Presence =
  | { kind: 'waiting' }
  | { kind: 'online' }
  | { kind: 'offline'; lastSeenMs: number }
  | { kind: 'connected' };

/**
 * Works out what the parent should see for a child:
 *   waiting   – no phone linked yet
 *   online    – the phone reported recently
 *   offline   – the phone has not reported for a while (closed, no internet
 *               or the app was uninstalled)
 *   connected – linked, but no activity recorded yet
 */
export function getPresence(child: ChildRecord, nowMs: number): Presence {
  if (child.status !== 'connected') {
    return { kind: 'waiting' };
  }
  const lastActive = Math.max(child.lastSeenAtMs ?? 0, child.pairedAtMs ?? 0);
  if (lastActive === 0) {
    return { kind: 'connected' };
  }
  return nowMs - lastActive <= ONLINE_WINDOW_MS
    ? { kind: 'online' }
    : { kind: 'offline', lastSeenMs: lastActive };
}

/** "just now / 5 min ago / 3 h ago / 2 days ago". */
export function formatAgo(pastMs: number, nowMs: number): string {
  const minutes = Math.floor(Math.max(0, nowMs - pastMs) / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} h ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** "Last seen just now / 5 min ago / 3 h ago / 2 days ago". */
export function formatLastSeen(lastSeenMs: number, nowMs: number): string {
  return `Last seen ${formatAgo(lastSeenMs, nowMs)}`;
}
