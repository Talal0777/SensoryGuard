import type { SupabaseClient, UserAttributes } from '@supabase/supabase-js';
import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import { createTemporaryClient, supabase } from '../backend/supabase';
import { forgetAllowedApps } from '../childMode/allowedApps';
import { forgetAccount } from '../childMode/passwordStop';
import { endSharing } from '../childMode/sharedPhone';
import { setCodeUnseen } from '../childMode/unseenCode';
import { GOOGLE_WEB_CLIENT_ID } from '../config/google';
import { errorCode, errorWithCode } from './authErrors';

/**
 * All sign-in and sign-out calls go through this file, so screens never
 * talk to Supabase or Google directly.
 */

/** "code-sent": the parent must first enter the code from their email. */
export type SignInResult = 'signed-in' | 'code-sent';

// ------------------------------------------------------------------- Google

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured) {
    return;
  }
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  googleConfigured = true;
}

/** The account chosen in Google's picker, or null if it was closed. */
export async function chooseGoogleAccount(): Promise<{
  idToken: string;
  email: string;
} | null> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) {
    return null;
  }
  const { idToken, user } = response.data;
  if (!idToken) {
    throw errorWithCode('DEVELOPER_ERROR');
  }
  return { idToken, email: user.email };
}

export type GoogleSignInResult = 'success' | 'cancelled';

export async function logInWithGoogle(): Promise<GoogleSignInResult> {
  const account = await chooseGoogleAccount();
  if (!account) {
    return 'cancelled';
  }
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: account.idToken,
  });
  if (error) {
    throw error;
  }
  return 'success';
}

// ------------------------------------------------------- email and password

/** A sign-up waiting for its email code. Kept in memory only. */
let pendingSignUp: { email: string; password: string; name?: string } | null =
  null;

const cleanEmail = (email: string) => email.trim().toLowerCase();

export async function logInWithEmail(
  rawEmail: string,
  password: string,
): Promise<SignInResult> {
  const email = cleanEmail(rawEmail);
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (!error) {
    return 'signed-in';
  }
  if (errorCode(error) !== 'email_not_confirmed') {
    throw error;
  }
  // Signed up earlier without entering the code: send a new one.
  try {
    await sendSignUpCode(email);
  } catch (sendError) {
    // A code from less than a minute ago still works.
    if (errorCode(sendError) !== 'over_email_send_rate_limit') {
      throw sendError;
    }
  }
  pendingSignUp = { email, password };
  return 'code-sent';
}

export async function signUpWithEmail(
  rawName: string,
  rawEmail: string,
  password: string,
): Promise<SignInResult> {
  const email = cleanEmail(rawEmail);
  const name = rawName.trim();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: name } },
  });
  if (error) {
    // Back from the code screen and trying again within a minute: the code
    // that was just sent still works.
    const codeJustSent =
      errorCode(error) === 'over_email_send_rate_limit' &&
      pendingSignUp?.email === email;
    if (!codeJustSent) {
      throw error;
    }
  } else if (data.session) {
    return 'signed-in';
  } else if (data.user?.identities?.length === 0) {
    // Supabase does not say directly that the email is taken.
    throw errorWithCode('user_already_exists');
  }
  pendingSignUp = { email, password, name };
  return 'code-sent';
}

export async function sendSignUpCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail(email),
  });
  if (error) {
    throw error;
  }
}

export async function sendPasswordResetCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(
    cleanEmail(email),
  );
  if (error) {
    throw error;
  }
}

/**
 * A code works once. If a later step fails (no internet, weak password), this
 * remembers that the code was right, so the parent can simply try again.
 */
let acceptedCode: { key: string; client: SupabaseClient } | null = null;

/**
 * Checks an emailed code, saves `changes` to the account and only then signs
 * the app in. Doing it on a separate connection keeps the app on this screen
 * until everything has worked.
 */
async function signInWithCode(
  type: 'email' | 'recovery',
  email: string,
  code: string,
  changes: UserAttributes | null,
): Promise<void> {
  const key = `${type} ${email} ${code}`;
  if (acceptedCode?.key !== key) {
    const client = createTemporaryClient();
    const { error } = await client.auth.verifyOtp({ email, token: code, type });
    if (error) {
      throw error;
    }
    acceptedCode = { key, client };
  }
  const { client } = acceptedCode;

  if (changes) {
    const { error } = await client.auth.updateUser(changes);
    // "The same password as before" is fine: it is the one they want.
    if (error && errorCode(error) !== 'same_password') {
      throw error;
    }
  }

  const { data, error: sessionError } = await client.auth.getSession();
  if (sessionError || !data.session) {
    acceptedCode = null;
    throw sessionError ?? errorWithCode('otp_expired');
  }
  const { error } = await supabase.auth.setSession(data.session);
  if (error) {
    throw error;
  }
  acceptedCode = null;
}

/** Finishes a sign-up with the code from the email. */
export async function confirmSignUp(
  rawEmail: string,
  code: string,
): Promise<void> {
  const email = cleanEmail(rawEmail);
  const pending = pendingSignUp?.email === email ? pendingSignUp : null;
  // The password is set again here, now that the email is proven. Otherwise
  // someone else could sign up with this email first and keep their password.
  await signInWithCode(
    'email',
    email,
    code,
    pending && {
      password: pending.password,
      ...(pending.name ? { data: { display_name: pending.name } } : {}),
    },
  );
  pendingSignUp = null;
}

/** Sets a new password with the code from the email, and signs in. */
export async function resetPassword(
  email: string,
  code: string,
  password: string,
): Promise<void> {
  await signInWithCode('recovery', cleanEmail(email), code, { password });
}

// ------------------------------------------------------------------ log out

/**
 * Signs out on this phone only. Works without internet too. Throws
 * "child_mode_running" while this phone is given to a child.
 */
export async function logOut(): Promise<void> {
  await endSharing();
  forgetAllowedApps();
  forgetAccount();
  await setCodeUnseen(false).catch(() => undefined);
  await supabase.auth.signOut({ scope: 'local' });
  try {
    // Also clears the chosen Google account, so the account picker shows next time.
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google: nothing to clear.
  }
}
