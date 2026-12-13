import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { clearSavedRole, getSavedRole, saveRole } from '../storage/roleStorage';
import type { UserRole } from '../types/role';

type RoleContextValue = {
  role: UserRole | null;
  /** True while the saved role is being read from storage. */
  loading: boolean;
  chooseRole: (role: UserRole) => Promise<void>;
  resetRole: () => Promise<void>;
};

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);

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

  const chooseRole = useCallback(async (next: UserRole) => {
    await saveRole(next);
    setRole(next);
  }, []);

  const resetRole = useCallback(async () => {
    await clearSavedRole();
    setRole(null);
  }, []);

  const value = useMemo(
    () => ({ role, loading, chooseRole, resetRole }),
    [role, loading, chooseRole, resetRole],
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
