import { statusCodes } from '@react-native-google-signin/google-signin';
import { isConnectionError } from '../backend/network';

const NO_INTERNET =
  'No internet connection. Check your connection and try again.';
const WRONG_LOGIN = 'Email or password is incorrect.';
const EMAIL_TAKEN =
  'An account with this email already exists. Try logging in.';
const TOO_MANY = 'Too many attempts. Please wait a few minutes and try again.';

/** Supabase's error codes, plus our own "different_account". */
const MESSAGES: Record<string, string> = {
  invalid_credentials: WRONG_LOGIN,
  user_not_found: WRONG_LOGIN,
  email_exists: EMAIL_TAKEN,
  user_already_exists: EMAIL_TAKEN,
  email_address_invalid: 'That email address is not valid.',
  otp_expired:
    'That code is wrong or has expired. Check it, or ask for a new one.',
  weak_password:
    'That password is too weak. Use at least 8 characters and avoid common passwords.',
  user_banned: 'This account has been disabled.',
  over_request_rate_limit: TOO_MANY,
  over_email_send_rate_limit:
    'Please wait a minute before asking for another email.',
  recent_sign_in_required:
    'For your security, log out, log back in and try again.',
  different_account:
    'That is a different account. Choose the account you are signed in with.',
  child_mode_running: 'This phone is in Child mode. Stop Child mode first.',
};

/** Google Sign-In error code meaning the app's SHA-1 or client ID is wrong. */
const GOOGLE_DEVELOPER_ERROR = '10';

export function errorWithCode(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

/** The error's code, or null. Database functions put it in the message. */
export function errorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof message === 'string' && message in MESSAGES) {
    return message;
  }
  return code === undefined || code === null ? null : String(code);
}

/** Turns any Supabase or Google Sign-In error into a sentence for the user. */
export function getAuthErrorMessage(error: unknown): string {
  if (isConnectionError(error)) {
    return NO_INTERNET;
  }
  const code = errorCode(error);
  if (code !== null && code in MESSAGES) {
    return MESSAGES[code];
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
