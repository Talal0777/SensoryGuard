import {
  doc,
  getFirestore,
  onSnapshot,
} from '@react-native-firebase/firestore';
import type { AppUsage, DayCounts } from '../pairing/types';

type Unsubscribe = () => void;

function toCount(value: unknown): number {
  return typeof value === 'number' && value > 0 ? Math.floor(value) : 0;
}

function toApps(value: unknown): AppUsage[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map(item => item as Record<string, unknown> | null)
    .filter(
      (item): item is Record<string, unknown> =>
        !!item && typeof item.packageName === 'string',
    )
    .map(item => ({
      packageName: item.packageName as string,
      name:
        typeof item.name === 'string' && item.name
          ? item.name
          : (item.packageName as string),
      ms: toCount(item.ms),
    }))
    .sort((a, b) => b.ms - a.ms);
}

/** Turns a daily report document into counts (zeros for missing fields). */
export function toDayCounts(
  data: Record<string, unknown> | undefined,
): DayCounts {
  return {
    seen: toCount(data?.seen),
    hidden: toCount(data?.hidden),
    screenTimeMs: toCount(data?.screenTimeMs),
    topApps: toApps(data?.topApps),
  };
}

/** Watches one day's report for a child (zeros if none yet). */
export function subscribeToDayCounts(
  parentUid: string,
  childId: string,
  day: string,
  onChange: (counts: DayCounts) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(
      getFirestore(),
      'families',
      parentUid,
      'children',
      childId,
      'days',
      day,
    ),
    snapshot => {
      onChange(
        toDayCounts(snapshot.data() as Record<string, unknown> | undefined),
      );
    },
    onError,
  );
}
