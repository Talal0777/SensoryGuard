import { useEffect, useMemo, useState } from 'react';
import type { DayCounts } from '../pairing/types';
import { dayKey } from './dayKey';
import { subscribeToDayCounts } from './reportsRepository';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type DayHistoryEntry = DayCounts & {
  /** "2026-12-17" */
  day: string;
  /** "Mon", or "Today" for the last entry. */
  label: string;
};

/** Noon on the given "yyyy-mm-dd" day, in the phone's time zone. */
function noonOf(day: string, offsetDays = 0): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date + offsetDays, 12);
}

/** The `days` days ending with `today` ("yyyy-mm-dd"), oldest first. */
export function lastDays(today: string, days: number): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    // Counted in calendar days, so daylight-saving changes cannot skip a day.
    keys.push(dayKey(noonOf(today, -offset).getTime()));
  }
  return keys;
}

function labelFor(day: string, isToday: boolean): string {
  return isToday ? 'Today' : WEEKDAYS[noonOf(day).getDay()];
}

/**
 * Live Shorts counts for the last `days` days (default a week) for one child.
 * Days without any Shorts count as zero.
 */
export function useDayHistory(
  parentUid: string | undefined,
  childId: string,
  nowMs: number,
  days = 7,
): DayHistoryEntry[] {
  const today = dayKey(nowMs);
  const keys = useMemo(() => lastDays(today, days), [today, days]);
  const [counts, setCounts] = useState<Record<string, DayCounts>>({});

  useEffect(() => {
    setCounts({});
    if (!parentUid) {
      return;
    }
    const unsubscribers = keys.map(day =>
      subscribeToDayCounts(
        parentUid,
        childId,
        day,
        dayCounts => setCounts(prev => ({ ...prev, [day]: dayCounts })),
        () => undefined,
      ),
    );
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [parentUid, childId, keys]);

  return keys.map((day, index) => ({
    day,
    label: labelFor(day, index === keys.length - 1),
    seen: counts[day]?.seen ?? 0,
    hidden: counts[day]?.hidden ?? 0,
    screenTimeMs: counts[day]?.screenTimeMs ?? 0,
    topApps: counts[day]?.topApps ?? [],
  }));
}
