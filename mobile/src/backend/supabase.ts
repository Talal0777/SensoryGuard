import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { fetchWithTimeout } from './network';

/**
 * The connection to our Supabase project.
 *
 * Both values are public and safe in the app: the publishable key only opens
 * what the database's security rules allow (see backend/supabase). The secret
 * key must never be put here.
 */
export const SUPABASE_URL = 'https://vgstxcrnhntnvpjishey.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_4_RiVEdlASsTKQfjtT3wEw_3HaU_2fQ';

/** Where the parent's sign-in is saved on the phone. */
export const SESSION_KEY = '@sensoryguard/parent-session';

/** The signed-in parent's connection. The sign-in survives a restart. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    storageKey: SESSION_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  // FamilyStore tries again by itself; more tries here only add waiting.
  db: { retry: false },
  global: { fetch: fetchWithTimeout },
});

/**
 * A separate connection that saves nothing on the phone. Used to check a code
 * or a password without signing the app itself in or out.
 */
export function createTemporaryClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      storageKey: '@sensoryguard/temporary-session',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchWithTimeout },
  });
}
