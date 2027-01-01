import type { ChildModeSession } from '../native/NativeProtection';

/** How long the session was not protected. Overlapping times count once. */
export function unprotectedMs({
  gaps,
  endedAtMs,
}: Pick<ChildModeSession, 'gaps' | 'endedAtMs'>): number {
  let coveredTo = 0;
  return [...gaps]
    .sort((a, b) => a.fromMs - b.fromMs)
    .reduce((total, gap) => {
      const from = Math.max(gap.fromMs, coveredTo);
      const to = gap.toMs || endedAtMs;
      coveredTo = Math.max(coveredTo, to);
      return total + Math.max(0, to - from);
    }, 0);
}
