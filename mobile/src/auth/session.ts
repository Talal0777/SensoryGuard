import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { SESSION_KEY } from '../backend/supabase';

/** The parts of the signed-in parent's account that the app uses. */
export type AuthProfile = {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** How the parent signs in, and so how they confirm who they are. */
  signInMethod: 'password' | 'google';
};

export function toProfile(user: User): AuthProfile {
  const { display_name, full_name, name } = user.user_metadata ?? {};
  const displayName = [display_name, full_name, name].find(
    value => typeof value === 'string' && value.trim() !== '',
  );
  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: displayName ?? null,
    signInMethod:
      user.app_metadata?.provider === 'google' ? 'google' : 'password',
  };
}

/** What is needed to check the parent's password again. */
export type SavedAccount = { uid: string; email: string; hasPassword: boolean };

async function readSavedUser(): Promise<User | null> {
  try {
    const saved = await AsyncStorage.getItem(SESSION_KEY);
    const user = saved ? (JSON.parse(saved)?.user as User | undefined) : null;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

/** The signed-in parent's account. One made with Google has no password. */
export async function readSavedAccount(): Promise<SavedAccount | null> {
  const user = await readSavedUser();
  const providers: unknown = user?.app_metadata?.providers;
  return user?.email
    ? {
        uid: user.id,
        email: user.email,
        hasPassword: Array.isArray(providers) && providers.includes('email'),
      }
    : null;
}

/**
 * Reads the saved sign-in straight from the phone. Needs no internet, so the
 * app can open at once, and a parent without a connection stays signed in.
 */
export async function readSavedProfile(): Promise<AuthProfile | null> {
  const user = await readSavedUser();
  return user && toProfile(user);
}
