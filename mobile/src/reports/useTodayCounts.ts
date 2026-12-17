import { useEffect, useState } from 'react';
import type { DayCounts } from '../pairing/types';
import { dayKey } from './dayKey';
import { subscribeToDayCounts } from './reportsRepository';

/**
 * Live counts of today's Shorts for one child. `nowMs` comes from the
 * parent screen's clock, so the counts switch to the new day at midnight.
 * Returns null while loading or if the counts could not be read.
 */
export function useTodayCounts(
  parentUid: string | undefined,
  childId: string,
  enabled: boolean,
  nowMs: number,
): DayCounts | null {
  const day = dayKey(nowMs);
  const [counts, setCounts] = useState<DayCounts | null>(null);

  useEffect(() => {
    setCounts(null);
    if (!parentUid || !enabled) {
      return;
    }
    return subscribeToDayCounts(parentUid, childId, day, setCounts, () =>
      setCounts(null),
    );
  }, [parentUid, childId, enabled, day]);

  return counts;
}
