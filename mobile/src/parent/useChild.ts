import { useEffect, useState } from 'react';
import { subscribeToChild } from '../pairing/familyRepository';
import type { ChildRecord } from '../pairing/types';

type State = {
  /** undefined while loading, null if the child was removed. */
  child: ChildRecord | null | undefined;
  loadError: boolean;
};

/** Watches one child's record. */
export function useChild(
  parentUid: string | undefined,
  childId: string,
): State {
  const [state, setState] = useState<State>({
    child: undefined,
    loadError: false,
  });

  useEffect(() => {
    if (!parentUid) {
      return;
    }
    return subscribeToChild(
      parentUid,
      childId,
      child => setState({ child, loadError: false }),
      () => setState(prev => ({ ...prev, loadError: true })),
    );
  }, [parentUid, childId]);

  return state;
}
