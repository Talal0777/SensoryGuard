import NativeProtection, { type StartResult } from '../native/NativeProtection';
import { readAllowedApps } from './allowedApps';
import { rememberAccount } from './passwordStop';

/** Gives the phone to a child, with the apps that were chosen for them. */
export async function startForChild(
  parentUid: string,
  childId: string,
): Promise<StartResult> {
  const apps = await readAllowedApps(parentUid, childId);
  await rememberAccount();
  const result = await NativeProtection!.startChildMode(childId, apps);
  if (result !== 'unknown_child') {
    return result;
  }
  // A child that was added a moment ago: read the children again, once.
  await NativeProtection!.refreshSharedPhone();
  return NativeProtection!.startChildMode(childId, apps);
}

const TRY_AGAIN = 'Child mode could not start. Please try again.';

/**
 * Why it did not start, in words; null if a setup step is missing, which the
 * setup itself shows.
 */
export function startProblem(result: StartResult): string | null {
  switch (result) {
    case 'pin_missing':
    case 'recovery_code_missing':
    case 'accessibility_off':
    case 'usage_access_off':
    case 'not_registered':
      return null;
    case 'protection_not_running':
      return 'Protection is still starting. Wait a few seconds and try again. If this stays, turn SensoryGuard protection off and on again in Accessibility settings.';
    case 'linked_phone':
      return "This phone is linked as a child's phone. Unlink it first, then you can use Child mode here.";
    case 'unknown_child':
      return 'This phone does not know this child yet. Check your internet connection and try again.';
    case 'not_saved':
      return 'Child mode could not start, because this phone could not save it. Free some storage space and try again.';
    default:
      return TRY_AGAIN;
  }
}

export const START_FAILED =
  'Child mode could not start. Check your internet connection and try again.';
