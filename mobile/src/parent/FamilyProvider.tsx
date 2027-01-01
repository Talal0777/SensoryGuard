import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { useChildMode } from '../childMode/useChildMode';
import { forgetSavedFamily } from '../family/familyCache';
import { FamilyStore } from '../family/FamilyStore';
import type { ChildRecord, SharedPhone } from '../family/types';
import type { ChildModeStatus } from '../native/NativeProtection';
import { useNow } from '../shared/hooks/useNow';

/** A child that appears within this time of being created was just added. */
const JUST_ADDED_MS = 10 * 60 * 1000;

type FamilyContextValue = {
  children: ChildRecord[];
  /** The parent's own phones that were used for Child mode. */
  sharedPhones: SharedPhone[];
  loading: boolean;
  error: string | null;
  /** The child shown on Home and Reports (null when there are none). */
  selected: ChildRecord | null;
  selectChild: (childId: string) => void;
  /** Whether the list to switch or add a child is open. */
  listOpen: boolean;
  setListOpen: (open: boolean) => void;
  /** Refreshed every 15 seconds, so the day changes at midnight. */
  nowMs: number;
  /**
   * The time to judge "Online", "Last seen" and warnings by. While the app
   * still shows what it saved earlier, that is the time it was saved, so a
   * phone does not look offline for a moment each time the app opens.
   */
  statusMs: number;
};

const FamilyContext = createContext<FamilyContextValue | null>(null);
const FamilyStoreContext = createContext<FamilyStore | null>(null);

/**
 * Sessions on this phone that have ended, even if the database could not be
 * told yet: they must not look as if they were running.
 */
function withEnded(
  children: ChildRecord[],
  status: ChildModeStatus | null,
): ChildRecord[] {
  const ended = new Map(
    (status?.sessions ?? [])
      .filter(({ endedAtMs }) => endedAtMs > 0)
      .map(({ id, endedAtMs }) => [id, endedAtMs]),
  );
  return children.map(child =>
    child.sessions.some(({ id, endedAtMs }) => !endedAtMs && ended.has(id))
      ? {
          ...child,
          sessions: child.sessions.map(session => ({
            ...session,
            endedAtMs: session.endedAtMs ?? ended.get(session.id) ?? null,
          })),
        }
      : child,
  );
}

/** Shares the parent's children, and which one is selected, on all screens. */
export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const { profile, initializing } = useAuth();
  const parentUid = profile?.uid;
  const store = useMemo(() => new FamilyStore(parentUid ?? null), [parentUid]);
  const family = useSyncExternalStore(store.subscribe, store.getState);
  const { status: childMode } = useChildMode();
  const shown = useMemo(
    () => withEnded(family.children, childMode),
    [family.children, childMode],
  );
  const nowMs = useNow(15 * 1000);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);

  // Up to date while the app is on screen, quiet in the background.
  useEffect(() => {
    store.showSaved();
    const follow = (state: string | null | undefined) =>
      state === 'background' ? store.stop() : store.start();
    follow(AppState.currentState);
    const subscription = AppState.addEventListener('change', follow);
    return () => {
      subscription.remove();
      store.stop();
    };
  }, [store]);

  // Logged out: nothing about the children stays on this phone.
  useEffect(() => {
    if (!initializing && !parentUid) {
      forgetSavedFamily();
    }
  }, [initializing, parentUid]);

  // Show a child right after the parent adds them.
  const known = useRef<{ store: FamilyStore; ids: Set<string> } | null>(null);
  useEffect(() => {
    if (family.loading) {
      return;
    }
    const before = known.current?.store === store ? known.current.ids : null;
    const added =
      before &&
      family.children.find(
        child =>
          !before.has(child.id) &&
          (child.createdAtMs === null ||
            Date.now() - child.createdAtMs < JUST_ADDED_MS),
      );
    if (added) {
      setSelectedId(added.id);
    }
    known.current = {
      store,
      ids: new Set(family.children.map(child => child.id)),
    };
  }, [store, family.loading, family.children]);

  const value = useMemo(
    () => ({
      children: shown,
      sharedPhones: family.sharedPhones,
      loading: family.loading,
      error: family.error,
      selected:
        shown.find(child => child.id === selectedId) ?? shown[0] ?? null,
      selectChild: setSelectedId,
      listOpen,
      setListOpen,
      nowMs,
      statusMs: family.savedAtMs ?? nowMs,
    }),
    [family, shown, selectedId, listOpen, nowMs],
  );

  return (
    <FamilyStoreContext.Provider value={store}>
      <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
    </FamilyStoreContext.Provider>
  );
}

export function useFamily(): FamilyContextValue {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error('useFamily must be used inside <FamilyProvider>.');
  }
  return context;
}

/** For changing the family. */
export function useFamilyStore(): FamilyStore {
  const store = useContext(FamilyStoreContext);
  if (!store) {
    throw new Error('useFamilyStore must be used inside <FamilyProvider>.');
  }
  return store;
}

/** One child; undefined while loading, null if the child was removed. */
export function useChild(childId: string): ChildRecord | null | undefined {
  const { children, loading } = useFamily();
  return (
    children.find(child => child.id === childId) ?? (loading ? undefined : null)
  );
}
