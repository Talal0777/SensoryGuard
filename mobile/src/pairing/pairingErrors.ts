import { PairingError } from './deviceRepository';

/** Turns an error from redeeming a code into a sentence for the child's screen. */
export function getPairingErrorMessage(error: unknown): string {
  if (error instanceof PairingError) {
    return error.message;
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  if (code === 'firestore/permission-denied') {
    return 'That code could not be used. It may have expired. Ask your parent for a new one.';
  }
  if (
    code === 'firestore/unavailable' ||
    code === 'auth/network-request-failed'
  ) {
    return 'No internet connection. Check your connection and try again.';
  }
  return 'Something went wrong while linking. Please try again.';
}
