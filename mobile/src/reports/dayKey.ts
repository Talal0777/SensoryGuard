/**
 * The date as "yyyy-mm-dd" in the phone's time zone. The child's phone uses
 * the same format (CloudReporter.kt) to name each day's report.
 */
export function dayKey(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Noon on the given "yyyy-mm-dd" day, in the phone's time zone. */
export function noonOf(day: string, offsetDays = 0): Date {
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
