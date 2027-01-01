import type { AppUsage, ChildRecord, DayCounts } from '../family/types';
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

/** One app used on two phones is one line. */
function addApps(a: AppUsage[], b: AppUsage[]): AppUsage[] {
  const total = new Map(a.map(app => [app.packageName, app]));
  b.forEach(app => {
    const ms = (total.get(app.packageName)?.ms ?? 0) + app.ms;
    total.set(app.packageName, { ...app, ms });
  });
  return [...total.values()].sort((x, y) => y.ms - x.ms);
}

export function addCounts(all: DayCounts[]): DayCounts {
  return all.reduce(
    (sum, day) => ({
      seen: sum.seen + day.seen,
      hidden: sum.hidden + day.hidden,
      screenTimeMs: sum.screenTimeMs + day.screenTimeMs,
      topApps: addApps(sum.topApps, day.topApps),
    }),
    NOTHING,
  );
}

/** One day on the child's own phone, and in Child mode on a parent's. */
function splitDay(child: ChildRecord, day: string) {
  return {
    ownPhone: child.days[day] ?? NOTHING,
    childMode: addCounts(
      child.sessions.flatMap(session => session.days[day] ?? []),
    ),
  };
}

export function todaySplit(child: ChildRecord, nowMs: number) {
  return splitDay(child, dayKey(nowMs));
}

function totalOf(child: ChildRecord, day: string): DayCounts {
  const { ownPhone, childMode } = splitDay(child, day);
  return addCounts([ownPhone, childMode]);
}

/** Today on all phones together, as the limits count it. */
export function todayCounts(child: ChildRecord, nowMs: number): DayCounts {
  return totalOf(child, dayKey(nowMs));
}

/** The last 7 days on all phones, oldest first. Days without a report count as zero. */
export function weekHistory(
  child: ChildRecord,
  nowMs: number,
): DayHistoryEntry[] {
  const today = dayKey(nowMs);
  return lastDays(today, 7).map(day => ({
    ...totalOf(child, day),
    day,
    label: day === today ? 'Today' : WEEKDAYS[noonOf(day).getDay()],
  }));
}
