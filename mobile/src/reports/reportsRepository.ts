import {
  doc,
  getFirestore,
  onSnapshot,
} from '@react-native-firebase/firestore';
import type { DayCounts } from '../pairing/types';

type Unsubscribe = () => void;

function toCount(value: unknown): number {
  return typeof value === 'number' && value > 0 ? Math.floor(value) : 0;
}

/** Watches one day's Shorts counts for a child (zeros if none yet). */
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
      const data = snapshot.data() as Record<string, unknown> | undefined;
      onChange({ seen: toCount(data?.seen), hidden: toCount(data?.hidden) });
    },
    onError,
  );
}
