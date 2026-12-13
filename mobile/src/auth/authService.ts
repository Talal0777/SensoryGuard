import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from '@react-native-firebase/auth';
import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config/firebase';

/**
 * All sign-in and sign-out calls go through this file, so screens never
 * talk to Firebase or Google directly.
 */

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured) {
    return;
  }
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  googleConfigured = true;
}

export async function logInWithEmail(
  email: string,
  password: string,
): Promise<void> {
  await signInWithEmailAndPassword(getAuth(), email.trim(), password);
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<void> {
  const credential = await createUserWithEmailAndPassword(
    getAuth(),
    email.trim(),
    password,
  );
  await updateProfile(credential.user, { displayName: name.trim() });
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getAuth(), email.trim());
}

export type GoogleSignInResult = 'success' | 'cancelled';

export async function logInWithGoogle(): Promise<GoogleSignInResult> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) {
    return 'cancelled';
  }

  const { idToken } = response.data;
  if (!idToken) {
    throw Object.assign(new Error('Google did not return an ID token.'), {
      code: 'DEVELOPER_ERROR',
    });
  }

  await signInWithCredential(getAuth(), GoogleAuthProvider.credential(idToken));
  return 'success';
}

export async function logOut(): Promise<void> {
  await firebaseSignOut(getAuth());
  try {
    // Also clears the chosen Google account, so the account picker shows next time.
    await GoogleSignin.signOut();
  } catch {
    // Not signed in with Google: nothing to clear.
  }
}
