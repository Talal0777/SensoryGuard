import { formatAgo, ONLINE_WINDOW_MS } from './presence';
import type { ChildRecord, ChildSession, DayCounts } from './types';
import { addCounts } from '../reports/dayHistory';

/** After this long without a report, the parent is warned. */
export const SILENT_WARNING_MS = 15 * 60 * 1000;

/** The session that has not ended, as far as its phone has reported. */
export function runningSession(child: ChildRecord): ChildSession | undefined {
  return child.sessions.find(({ endedAtMs }) => endedAtMs === null);
}

export function lastHeardMs({ phone, startedAtMs }: ChildSession): number {
  return Math.max(startedAtMs, phone?.lastSeenAtMs ?? 0);
}

export function isSilent(session: ChildSession, nowMs: number): boolean {
  return nowMs - lastHeardMs(session) >= SILENT_WARNING_MS;
}

/**
 * "On now", only if the phone has reported recently. Otherwise it may have
 * ended without the phone being able to say so.
 */
export function describeRunning(
  session: ChildSession,
  nowMs: number,
): { live: boolean; text: string } {
  const heard = lastHeardMs(session);
  return nowMs - heard <= ONLINE_WINDOW_MS
    ? { live: true, text: 'On now' }
    : { live: false, text: `Last heard from ${formatAgo(heard, nowMs)}` };
}

/** All days of a session together. */
export function sessionTotal(session: ChildSession): DayCounts {
  return addCounts(Object.values(session.days));
}
