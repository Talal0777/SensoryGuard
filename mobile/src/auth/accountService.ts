import { createTemporaryClient, supabase } from '../backend/supabase';
import { checkChildModeIsOff } from '../childMode/sharedPhone';
import { errorCode, errorWithCode } from './authErrors';
import { chooseGoogleAccount, logOut } from './authService';
import type { AuthProfile } from './session';

/**
 * Deletes the parent's account and everything in it: every child with its
 * history and phone link. The parent proves who they are first, with their
 * password or their Google account; the database also checks this itself.
 *
 * Returns false if the Google picker was closed, and then deletes nothing.
 */
export async function deleteAccount(
  profile: AuthProfile,
  password: string,
): Promise<boolean> {
  await checkChildModeIsOff();

  // An earlier try may have worked while its reply got lost on the way.
  const { error: accountError } = await supabase.auth.getUser();
  if (errorCode(accountError) === 'user_not_found') {
    await logOut();
    return true;
  }
  if (accountError) {
    throw accountError;
  }

  const email = profile.email ?? '';
  // Separate from the app's own sign-in, so a failure changes nothing here.
  const client = createTemporaryClient();

  let signIn;
  if (profile.signInMethod === 'google') {
    const account = await chooseGoogleAccount();
    if (!account) {
      return false;
    }
    // Checked before signing in, which would create an account for it.
    if (account.email.toLowerCase() !== email.toLowerCase()) {
      throw errorWithCode('different_account');
    }
    signIn = await client.auth.signInWithIdToken({
      provider: 'google',
      token: account.idToken,
    });
  } else {
    signIn = await client.auth.signInWithPassword({ email, password });
  }
  if (signIn.error) {
    throw signIn.error;
  }
  if (signIn.data.user?.id !== profile.uid) {
    throw errorWithCode('different_account');
  }

  const { error } = await client.rpc('delete_my_account');
  if (error) {
    throw error;
  }
  await logOut();
  return true;
}
