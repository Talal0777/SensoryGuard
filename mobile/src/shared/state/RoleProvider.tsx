import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setOpenChildMode } from '../../childMode/openChildMode';
import { clearSavedRole, getSavedRole, saveRole } from '../storage/roleStorage';
import type { UserRole } from '../types/role';

type RoleContextValue = {
  role: UserRole | null;
  /** True while the saved role is being read from storage. */
  loading: boolean;
  /** True after a chosen role was taken back, to choose between two phones. */
  wasReset: boolean;
  /** `childMode`: the parent wants to give this phone to a child right away. */
  chooseRole: (
    role: UserRole,
    options?: { childMode: boolean },
  ) => Promise<void>;
  resetRole: () => Promise<void>;
};

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [wasReset, setWasReset] = useState(false);

  useEffect(() => {
    let active = true;
    getSavedRole()
      .catch(() => null)
      .then(saved => {
        if (active) {
          setRole(saved);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseRole = useCallback(
    async (next: UserRole, { childMode } = { childMode: false }) => {
      await setOpenChildMode(childMode);
      await saveRole(next);
      setRole(next);
    },
    [],
  );

  const resetRole = useCallback(async () => {
    await clearSavedRole();
    await setOpenChildMode(false);
    setWasReset(true);
    setRole(null);
  }, []);

  const value = useMemo(
    () => ({ role, loading, wasReset, chooseRole, resetRole }),
    [role, loading, wasReset, chooseRole, resetRole],
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used inside <RoleProvider>.');
  }
  return context;
}
