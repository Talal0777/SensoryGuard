import type { ChildRecord, DayCounts } from '../family/types';
import { dayKey, lastDays, noonOf } from './dayKey';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type DayHistoryEntry = DayCounts & {
  /** "2026-12-17" */
  day: string;
  /** "Mon", or "Today" for the last entry. */
  label: string;
};

const NOTHING: DayCounts = {
  seen: 0,
  hidden: 0,
  screenTimeMs: 0,
  topApps: [],
};

/** What the child's phone reported for today (zeros if nothing yet). */
export function todayCounts(child: ChildRecord, nowMs: number): DayCounts {
  return child.days[dayKey(nowMs)] ?? NOTHING;
}

/** The last 7 days, oldest first. Days without a report count as zero. */
export function weekHistory(
  child: ChildRecord,
  nowMs: number,
): DayHistoryEntry[] {
  const today = dayKey(nowMs);
  return lastDays(today, 7).map(day => ({
    ...(child.days[day] ?? NOTHING),
    day,
    label: day === today ? 'Today' : WEEKDAYS[noonOf(day).getDay()],
  }));
}
