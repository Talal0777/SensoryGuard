import { errorCode, errorWithCode } from '../auth/authErrors';
import { supabase } from '../backend/supabase';
import NativeProtection from '../native/NativeProtection';

/**
 * Makes this phone the parent's own phone for child mode, and ends that again.
 * The protection service reports with the phone's own anonymous sign-in: it
 * gets a one-time code from here, never the parent's login.
 */

/** The error's code if something must wait until child mode is stopped. */
const CHILD_MODE_RUNNING = 'child_mode_running';

export function isChildModeRunning(error: unknown): boolean {
  return errorCode(error) === CHILD_MODE_RUNNING;
}

/**
 * Registers this phone for the parent who is logged in. Needs internet. Throws
 * an error with the problem as its code if it did not work.
 */
export async function registerThisPhone(parentId: string): Promise<void> {
  if (!NativeProtection) {
    throw errorWithCode('not_available');
  }
  const { data, error } = await supabase.rpc('issue_shared_phone_code');
  if (error) {
    throw error;
  }
  const status = await NativeProtection.registerSharedPhone(
    data.code,
    parentId,
  );
  if (status !== 'registered') {
    throw errorWithCode(status);
  }
}

/** Throws "child_mode_running" while a child has this phone. */
export async function checkChildModeIsOff(): Promise<void> {
  const status = await NativeProtection?.getChildMode();
  if (status?.running) {
    throw errorWithCode(CHILD_MODE_RUNNING);
  }
}

/**
 * Before logging out: the service sends what is left and forgets child mode,
 * and the phone is removed from the account. Without internet it only stays in
 * the parent's list of phones. Throws "child_mode_running" while a child has
 * this phone, and then changes nothing.
 */
export async function endSharing(): Promise<void> {
  const result = await NativeProtection?.endSharing();
  if (result?.status === CHILD_MODE_RUNNING) {
    throw errorWithCode(CHILD_MODE_RUNNING);
  }
  if (result?.phoneId) {
    // A failure comes back as "error" and must not stop the parent.
    await supabase.rpc('remove_shared_phone', { p_phone_id: result.phoneId });
  }
}
