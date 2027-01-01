import type { ChildControls } from '../family/types';
import { formatDuration } from '../reports/formatDuration';

/** "10 Shorts and 40 min left today", or "No limits set". */
export function describeLeft(
  {
    dailyLimit,
    screenTimeLimit,
  }: Pick<ChildControls, 'dailyLimit' | 'screenTimeLimit'>,
  used: { seen: number; screenTimeMs: number },
): string {
  const left: string[] = [];
  if (dailyLimit > 0) {
    const shorts = Math.max(0, dailyLimit - used.seen);
    left.push(`${shorts} ${shorts === 1 ? 'Short' : 'Shorts'}`);
  }
  if (screenTimeLimit > 0) {
    left.push(formatDuration(screenTimeLimit * 60000 - used.screenTimeMs));
  }
  return left.length === 0
    ? 'No limits set'
    : `${left.join(' and ')} left today`;
}
