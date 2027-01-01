import AsyncStorage from '@react-native-async-storage/async-storage';
import { errorCode } from '../auth/authErrors';
import { readSavedAccount, type SavedAccount } from '../auth/session';
import { createTemporaryClient } from '../backend/supabase';
import NativeProtection, { type StopAttempt } from '../native/NativeProtection';

/**
 * Stopping Child mode with the password of the account that started it. The
 * password is never saved or logged, and the app's own sign-in is not touched.
 */

/** Kept while Child mode is on, because the sign-in can expire meanwhile. */
const ACCOUNT_KEY = '@sensoryguard/child-mode-account';

/** Before a start: remembers whose password can stop it. */
export async function rememberAccount(): Promise<void> {
  const account = await readSavedAccount();
  if (account) {
    await AsyncStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  }
}

export function forgetAccount(): void {
  AsyncStorage.removeItem(ACCOUNT_KEY).catch(() => undefined);
}

/** The account that started Child mode, or null if it is not known. */
export async function readAccount(): Promise<SavedAccount | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(ACCOUNT_KEY)) ?? '');
    if (typeof saved?.uid === 'string') {
      return saved;
    }
  } catch {
    // Not saved: the sign-in may still be there.
  }
  return readSavedAccount();
}

async function checkPassword(
  account: SavedAccount,
  password: string,
): Promise<'correct' | 'wrong' | 'no_answer'> {
  const client = createTemporaryClient();
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: account.email,
      password,
    });
    if (error) {
      return errorCode(error) === 'invalid_credentials' ? 'wrong' : 'no_answer';
    }
    // Only this was needed: end it again, without waiting for the reply.
    client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return data.user?.id === account.uid ? 'correct' : 'wrong';
  } catch {
    return 'no_answer';
  }
}

/**
 * The phone counts the try before the password is checked, so it shares the
 * wait with the PIN. Without an answer from the server the try does not count.
 */
export async function stopWithPassword(
  account: SavedAccount,
  password: string,
): Promise<StopAttempt> {
  const attempt = await NativeProtection!.beginPasswordTry();
  if (attempt.status !== 'ready') {
    return attempt;
  }
  const result = await checkPassword(account, password);
  return NativeProtection!.finishPasswordTry(attempt.token, result);
}
