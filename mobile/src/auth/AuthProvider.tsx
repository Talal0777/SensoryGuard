import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getAuth,
  onAuthStateChanged,
  type User,
} from '@react-native-firebase/auth';
import { configureGoogleSignIn } from './authService';

/** The parts of the signed-in account the app uses. */
export type AuthProfile = {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** True for a child's phone, which signs in without an account. */
  isAnonymous: boolean;
};

type AuthContextValue = {
  profile: AuthProfile | null;
  /** True until Firebase reports whether someone is signed in. */
  initializing: boolean;
  /** Re-reads the current user, e.g. after the display name changes. */
  refreshProfile: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function toProfile(user: User | null): AuthProfile | null {
  if (!user) {
    return null;
  }
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    configureGoogleSignIn();
    const unsubscribe = onAuthStateChanged(getAuth(), user => {
      setProfile(toProfile(user));
      setInitializing(false);
    });
    return unsubscribe;
  }, []);

  const refreshProfile = useCallback(() => {
    setProfile(toProfile(getAuth().currentUser));
  }, []);

  const value = useMemo(
    () => ({ profile, initializing, refreshProfile }),
    [profile, initializing, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return context;
}
