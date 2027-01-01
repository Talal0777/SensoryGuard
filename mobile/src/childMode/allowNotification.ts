import { PermissionsAndroid, Platform } from 'react-native';
import NativeProtection from '../native/NativeProtection';

const PERMISSION = 'android.permission.POST_NOTIFICATIONS';
/** Before Android 13, notifications need no permission. */
const ASKS_SINCE = 33;

/**
 * Lets Android ask for the "Child mode is on" notification. If Android does
 * not ask (any more), its notification settings open.
 */
export async function allowNotification(): Promise<void> {
  if (
    Number(Platform.Version) >= ASKS_SINCE &&
    !(await PermissionsAndroid.check(PERMISSION))
  ) {
    const answer = await PermissionsAndroid.request(PERMISSION);
    if (answer !== PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return;
    }
  }
  NativeProtection?.openNotificationSettings();
}
