/** "2 h 15 min", "45 min", "less than 1 min", "0 min". */
export function formatDuration(ms: number): string {
  if (ms <= 0) {
    return '0 min';
  }
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) {
    return 'less than 1 min';
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** A screen time limit in minutes: "No limit", "1 h", "1 h 30 min". */
export function formatLimit(minutes: number): string {
  return minutes <= 0 ? 'No limit' : formatDuration(minutes * 60000);
}
