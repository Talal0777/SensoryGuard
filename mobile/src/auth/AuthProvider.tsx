import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '../backend/supabase';
import { configureGoogleSignIn } from './authService';
import { readSavedProfile, toProfile, type AuthProfile } from './session';

type AuthContextValue = {
  /** The signed-in parent, or null. A child's phone never has one. */
  profile: AuthProfile | null;
  /** True until the saved sign-in has been read from the phone. */
  initializing: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Keeps the same object when nothing changed, so screens do not redraw. */
function keepIfSame(next: AuthProfile | null) {
  return (current: AuthProfile | null) =>
    JSON.stringify(current) === JSON.stringify(next) ? current : next;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;
    let heardFromSupabase = false;

    configureGoogleSignIn();

    const showSaved = () =>
      readSavedProfile().then(saved => {
        if (active && !heardFromSupabase) {
          setProfile(keepIfSame(saved));
          setInitializing(false);
        }
      });
    showSaved();

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        heardFromSupabase = true;
        setProfile(keepIfSame(toProfile(session.user)));
        setInitializing(false);
      } else if (event === 'SIGNED_OUT') {
        heardFromSupabase = true;
        setProfile(null);
        setInitializing(false);
      }
      // Any other event without a session only means that Supabase could not be
      // reached to renew the sign-in: the saved one stays.
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // The sign-in is renewed only while the app is open.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });
    return () => subscription.remove();
  }, []);

  const value = useMemo(
    () => ({ profile, initializing }),
    [profile, initializing],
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
