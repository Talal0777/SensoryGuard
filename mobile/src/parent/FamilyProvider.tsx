import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../auth/AuthProvider';
import type { ChildRecord } from '../pairing/types';
import { useChildren } from '../pairing/useChildren';
import { useNow } from '../shared/hooks/useNow';

/** A child that appears within this time of being created was just added. */
const JUST_ADDED_MS = 10 * 60 * 1000;

type FamilyContextValue = {
  parentUid: string | undefined;
  children: ChildRecord[];
  loading: boolean;
  error: string | null;
  /** The child shown on Home and Reports (null when there are none). */
  selected: ChildRecord | null;
  selectChild: (childId: string) => void;
  /** Whether the list to switch or add a child is open. */
  listOpen: boolean;
  setListOpen: (open: boolean) => void;
  /** Refreshed every 15 seconds, so "Online" and "Last seen" stay right. */
  nowMs: number;
};

const FamilyContext = createContext<FamilyContextValue | null>(null);

/** Shares the parent's children, and which one is selected, between tabs. */
export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const parentUid = useAuth().profile?.uid;
  const family = useChildren(parentUid);
  const nowMs = useNow(15 * 1000);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);

  // Show a child right after the parent adds them.
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (family.loading) {
      return;
    }
    const known = knownIds.current;
    const added = known
      ? family.children.find(
          child =>
            !known.has(child.id) &&
            (child.createdAtMs === null ||
              Date.now() - child.createdAtMs < JUST_ADDED_MS),
        )
      : undefined;
    if (added) {
      setSelectedId(added.id);
    }
    knownIds.current = new Set(family.children.map(child => child.id));
  }, [family.loading, family.children]);

  const value = useMemo(
    () => ({
      ...family,
      parentUid,
      selected:
        family.children.find(child => child.id === selectedId) ??
        family.children[0] ??
        null,
      selectChild: setSelectedId,
      listOpen,
      setListOpen,
      nowMs,
    }),
    [family, parentUid, selectedId, listOpen, nowMs],
  );

  return (
    <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
  );
}

export function useFamily(): FamilyContextValue {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error('useFamily must be used inside <FamilyProvider>.');
  }
  return context;
}
