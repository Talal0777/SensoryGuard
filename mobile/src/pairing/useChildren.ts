import { useEffect, useState } from 'react';
import { subscribeToChildren } from './familyRepository';
import type { ChildRecord } from './types';

type State = {
  children: ChildRecord[];
  loading: boolean;
  error: string | null;
};

/** Live list of the parent's children from Firestore. */
export function useChildren(parentUid: string | undefined): State {
  const [state, setState] = useState<State>({
    children: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    if (!parentUid) {
      return;
    }
    return subscribeToChildren(
      parentUid,
      children => setState({ children, loading: false, error: null }),
      () =>
        setState(prev => ({
          ...prev,
          loading: false,
          error: "Couldn't load your children. Check your internet connection.",
        })),
    );
  }, [parentUid]);

  return state;
}
