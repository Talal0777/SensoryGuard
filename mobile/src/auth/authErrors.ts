import { statusCodes } from '@react-native-google-signin/google-signin';

const FIREBASE_MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'That email address is not valid.',
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/email-already-in-use':
    'An account with this email already exists. Try logging in.',
  'auth/weak-password': 'That password is too weak. Use at least 8 characters.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests':
    'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed':
    'No internet connection. Check your connection and try again.',
  'auth/account-exists-with-different-credential':
    'This email is already registered with a different sign-in method.',
  'auth/user-mismatch':
    'That is a different account. Choose the account you are signed in with.',
  'auth/requires-recent-login':
    'For your security, log out, log back in and try again.',
};

/** Google Sign-In error code meaning the app's SHA-1 or client ID is wrong. */
const GOOGLE_DEVELOPER_ERROR = '10';

function getCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return code == null ? null : String(code);
  }
  return null;
}

/** Turns any Firebase or Google Sign-In error into a sentence for the user. */
export function getAuthErrorMessage(error: unknown): string {
  const code = getCode(error);
  if (code === null) {
    return 'Something went wrong. Please try again.';
  }
  if (code in FIREBASE_MESSAGES) {
    return FIREBASE_MESSAGES[code];
  }
  if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
    return 'Google Play services is missing or out of date on this phone.';
  }
  if (code === statusCodes.IN_PROGRESS) {
    return 'Google sign-in is already in progress.';
  }
  if (code === GOOGLE_DEVELOPER_ERROR || code === 'DEVELOPER_ERROR') {
    return "Google sign-in isn't available right now. Log in with your email and password instead.";
  }
  return 'Something went wrong. Please try again.';
}
