const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "1 Jan" */
export function formatDay(ms: number): string {
  const date = new Date(ms);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "4:10 PM" */
export function formatTime(ms: number): string {
  const date = new Date(ms);
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const half = date.getHours() < 12 ? 'AM' : 'PM';
  return `${date.getHours() % 12 || 12}:${minutes} ${half}`;
}

/** "4:10 to 4:45 PM", or with the days if it went past midnight. */
export function formatTimeRange(fromMs: number, toMs: number): string {
  const from = formatTime(fromMs);
  const to = formatTime(toMs);
  if (new Date(fromMs).toDateString() !== new Date(toMs).toDateString()) {
    return `${formatDay(fromMs)}, ${from} to ${formatDay(toMs)}, ${to}`;
  }
  return from.slice(-2) === to.slice(-2)
    ? `${from.slice(0, -3)} to ${to}`
    : `${from} to ${to}`;
}
